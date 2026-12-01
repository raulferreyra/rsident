package main

import (
	"context"
	"log"
	"os"
	"os/signal"
	"syscall"
	"time"

	"cloud.google.com/go/firestore"
	"github.com/joho/godotenv"
	"github.com/raulferreyra/rsident/backend/internal/config"
	"github.com/raulferreyra/rsident/backend/internal/logging"
	"github.com/raulferreyra/rsident/backend/internal/queue"
	"github.com/raulferreyra/rsident/backend/internal/services"
)

func main() {
	_ = godotenv.Load()
	if err := logging.Init(); err != nil {
		log.Fatal(err)
	}
	defer logging.Close()

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	firebase, err := config.NewFirebase(ctx)
	if err != nil {
		log.Fatalf("Inicializando Firebase: %v", err)
	}
	defer firebase.Firestore.Close()

	sqsQueue, err := queue.NewSQS(ctx)
	if err != nil {
		log.Fatalf("Inicializando SQS: %v", err)
	}
	mailer := services.NewMailerFromEnv()
	orders := services.NewOrderService(firebase.Firestore, mailer)

	log.Println("RSIDENT notification worker iniciado")
	for ctx.Err() == nil {
		messages, receiveErr := sqsQueue.Receive(ctx)
		if receiveErr != nil {
			if ctx.Err() != nil {
				break
			}
			logging.Error.Printf("Error recibiendo mensajes SQS: %v", receiveErr)
			time.Sleep(5 * time.Second)
			continue
		}
		for _, message := range messages {
			if message.Body == nil || message.ReceiptHandle == nil {
				continue
			}
			if err := processOrder(ctx, firebase.Firestore, orders, mailer, *message.Body); err != nil {
				logging.Error.Printf("Notificación pendiente para pedido %s: %v", *message.Body, err)
				// No borrar: SQS volverá a entregarlo y aplicará la política de DLQ.
				continue
			}
			if err := sqsQueue.Delete(ctx, *message.ReceiptHandle); err != nil {
				logging.Error.Printf("No se pudo borrar mensaje SQS del pedido %s: %v", *message.Body, err)
			}
		}
	}
}

func processOrder(ctx context.Context, db *firestore.Client, orders *services.OrderService, mailer *services.Mailer, orderID string) error {
	order, err := orders.Get(ctx, orderID)
	if err != nil {
		return err
	}
	if !order.CustomerEmailSent {
		if err := mailer.SendCustomerOrderEmail(*order); err != nil {
			return err
		}
		if _, err := db.Collection("orders").Doc(orderID).Set(ctx, map[string]interface{}{"customerEmailSent": true, "updatedAt": time.Now().UTC()}, firestore.MergeAll); err != nil {
			return err
		}
	}
	if !order.CompanyEmailSent {
		if err := mailer.SendCompanyOrderEmail(*order); err != nil {
			return err
		}
		if _, err := db.Collection("orders").Doc(orderID).Set(ctx, map[string]interface{}{"companyEmailSent": true, "updatedAt": time.Now().UTC()}, firestore.MergeAll); err != nil {
			return err
		}
	}
	return nil
}

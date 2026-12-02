package services

import (
	"fmt"
	"net/smtp"
	"os"
	"strconv"
	"strings"

	"github.com/raulferreyra/rsident/backend/internal/logging"
	"github.com/raulferreyra/rsident/backend/internal/models"
)

type Mailer struct {
	host, port, username, password, from, company string
}

func NewMailerFromEnv() *Mailer {
	m := &Mailer{
		host: os.Getenv("SMTP_HOST"), port: os.Getenv("SMTP_PORT"),
		username: os.Getenv("SMTP_USER"),
		password: strings.ReplaceAll(os.Getenv("SMTP_PASSWORD"), " ", ""),
		from:     os.Getenv("SMTP_FROM"), company: os.Getenv("ORDER_NOTIFICATION_EMAIL"),
	}
	if m.port == "" {
		m.port = "587"
	}
	if m.from == "" {
		m.from = m.username
	}
	return m
}

func (m *Mailer) configured() bool {
	return m != nil && m.host != "" && m.port != "" && m.username != "" && m.password != "" && m.from != "" && m.company != ""
}

func (m *Mailer) SendCustomerOrderEmail(order models.Order) error {
	if !m.configured() {
		return fmt.Errorf("configuración SMTP incompleta")
	}
	return m.send(order.CustomerEmail, "RSIDENT - Confirmación de compra "+order.OrderNumber, buildCustomerEmail(order))
}

func (m *Mailer) SendCompanyOrderEmail(order models.Order) error {
	if !m.configured() {
		return fmt.Errorf("configuración SMTP incompleta")
	}
	return m.send(m.company, "RSIDENT - Nueva compra "+order.OrderNumber, buildCompanyEmail(order))
}

func (m *Mailer) send(to, subject, body string) error {
	port, err := strconv.Atoi(m.port)
	if err != nil {
		return fmt.Errorf("puerto SMTP inválido: %w", err)
	}
	auth := smtp.PlainAuth("", m.username, m.password, m.host)
	message := strings.Join([]string{
		"From: " + m.from, "To: " + to, "Subject: " + subject,
		"MIME-Version: 1.0", "Content-Type: text/plain; charset=UTF-8", "", body,
	}, "\r\n")
	if err := smtp.SendMail(m.host+":"+strconv.Itoa(port), auth, m.from, []string{to}, []byte(message)); err != nil {
		logging.Error.Printf("Error enviando correo a %s: %v", to, err)
		return err
	}
	return nil
}

func buildCustomerEmail(order models.Order) string {
	var b strings.Builder
	b.WriteString("Hola,\n\nTu compra en RSIDENT ha sido registrada correctamente.\n\n")
	b.WriteString("Pedido: " + order.OrderNumber + "\n")
	b.WriteString(fmt.Sprintf("Total: S/ %.2f\n", order.Total))
	b.WriteString("Envío: Shalom - " + order.ShippingZone + "\n")
	b.WriteString("Destino: " + order.Department + " / " + order.Province + " / " + order.District + "\n")
	b.WriteString("Dirección: " + order.Address + "\n")
	if order.AddressRef != "" {
		b.WriteString("Referencia: " + order.AddressRef + "\n")
	}
	b.WriteString("Método de pago: " + order.PaymentMethod + "\n")
	b.WriteString("Persona que recogerá: " + order.PickupName + "\nDNI: " + order.PickupDNI + "\n\n")
	b.WriteString("Te informaremos por este medio sobre la tienda Shalom donde podrás recoger tu pedido.\n\nGracias por comprar en RSIDENT.")
	return b.String()
}

func buildCompanyEmail(order models.Order) string {
	var b strings.Builder
	b.WriteString("Nueva compra registrada en RSIDENT.\n\nPedido: " + order.OrderNumber + "\n")
	b.WriteString("Cliente: " + order.CustomerEmail + "\n")
	b.WriteString("Destino: " + order.Department + " / " + order.Province + " / " + order.District + "\n")
	b.WriteString("Dirección: " + order.Address + "\n")
	if order.AddressRef != "" {
		b.WriteString("Referencia: " + order.AddressRef + "\n")
	}
	if order.Latitude != nil && order.Longitude != nil {
		b.WriteString(fmt.Sprintf("Coordenadas: %.6f, %.6f\n", *order.Latitude, *order.Longitude))
	}
	b.WriteString("Método de pago: " + order.PaymentMethod + "\nZona: " + order.ShippingZone + "\nCourier: Shalom\n")
	b.WriteString("Persona que recoge: " + order.PickupName + "\nDNI: " + order.PickupDNI + "\n")
	b.WriteString(fmt.Sprintf("Subtotal: S/ %.2f\nEnvío: S/ %.2f\nTotal: S/ %.2f\n\nProductos:\n", order.Subtotal, order.ShippingCost, order.Total))
	for _, item := range order.Items {
		b.WriteString(fmt.Sprintf("- %s | %s | %s | %d x S/ %.2f = S/ %.2f\n", item.ProductName, item.ColorName, item.Size, item.Quantity, item.UnitPrice, item.Subtotal))
	}
	b.WriteString("\nComprobante de pago: " + order.PaymentProofURL)
	return b.String()
}

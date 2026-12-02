package queue

import (
	"context"
	"fmt"
	"os"

	awsconfig "github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/sqs"
	"github.com/aws/aws-sdk-go-v2/service/sqs/types"
)

type SQS struct {
	client   *sqs.Client
	queueURL string
}

func NewSQS(ctx context.Context) (*SQS, error) {
	region := os.Getenv("AWS_REGION")
	if region == "" {
		return nil, fmt.Errorf("AWS_REGION no está configurado")
	}
	queueURL := os.Getenv("SQS_ORDER_NOTIFICATIONS_URL")
	if queueURL == "" {
		return nil, fmt.Errorf("SQS_ORDER_NOTIFICATIONS_URL no está configurado")
	}
	cfg, err := awsconfig.LoadDefaultConfig(ctx, awsconfig.WithRegion(region))
	if err != nil {
		return nil, fmt.Errorf("cargando configuración AWS: %w", err)
	}
	return &SQS{client: sqs.NewFromConfig(cfg), queueURL: queueURL}, nil
}

func (s *SQS) PublishOrderNotification(ctx context.Context, orderID string) error {
	_, err := s.client.SendMessage(ctx, &sqs.SendMessageInput{
		QueueUrl:    &s.queueURL,
		MessageBody: &orderID,
	})
	if err != nil {
		return fmt.Errorf("publicando notificación en SQS: %w", err)
	}
	return nil
}

func (s *SQS) Receive(ctx context.Context) ([]types.Message, error) {
	result, err := s.client.ReceiveMessage(ctx, &sqs.ReceiveMessageInput{
		QueueUrl: &s.queueURL, MaxNumberOfMessages: 1,
		WaitTimeSeconds: 20, VisibilityTimeout: 90,
	})
	if err != nil {
		return nil, err
	}
	return result.Messages, nil
}

func (s *SQS) Delete(ctx context.Context, receipt string) error {
	_, err := s.client.DeleteMessage(ctx, &sqs.DeleteMessageInput{QueueUrl: &s.queueURL, ReceiptHandle: &receipt})
	return err
}

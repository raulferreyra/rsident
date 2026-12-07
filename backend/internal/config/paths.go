package config

import (
	"os"
	"strings"
)

func UploadsDir() string {
	path := strings.TrimSpace(os.Getenv("UPLOADS_DIR"))
	if path == "" {
		return "uploads"
	}
	return path
}

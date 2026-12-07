package handlers

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/raulferreyra/rsident/backend/internal/services"
)

func Dashboard(productService *services.ProductService, orderService *services.OrderService) gin.HandlerFunc {
	return func(c *gin.Context) {
		uid, exists := c.Get("firebase_uid")
		if !exists {
			c.JSON(http.StatusUnauthorized, gin.H{
				"error": "Usuario no autenticado",
			})
			return
		}

		products, err := productService.List(c.Request.Context(), true)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{
				"error": "No se pudieron obtener las estadísticas de productos",
			})
			return
		}

		orders, err := orderService.List(c.Request.Context())
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{
				"error": "No se pudieron obtener las estadísticas de pedidos",
			})
			return
		}

		customers := make(map[string]struct{})
		for _, order := range orders {
			email := strings.ToLower(strings.TrimSpace(order.CustomerEmail))
			if email != "" {
				customers[email] = struct{}{}
			}
		}

		c.JSON(http.StatusOK, gin.H{
			"message":   "Acceso autorizado",
			"uid":       uid,
			"products":  len(products),
			"orders":    len(orders),
			"customers": len(customers),
		})
	}
}

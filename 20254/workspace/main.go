// Order list microservice - INITIAL (slow) version.
// Known problems: N+1 queries in the list handler, no cache, tiny pool.
package main

import (
	"encoding/json"
	"log"
	"net/http"
	"os"
	"strconv"
)

var store *Store
var apiKey string

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func auth(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-API-Key") != apiKey {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
			return
		}
		next(w, r)
	}
}

func parsePage(r *http.Request) (int, int, bool) {
	page, err1 := strconv.Atoi(r.URL.Query().Get("page"))
	size, err2 := strconv.Atoi(r.URL.Query().Get("page_size"))
	if r.URL.Query().Get("page") == "" {
		page, err1 = 1, nil
	}
	if r.URL.Query().Get("page_size") == "" {
		size, err2 = 20, nil
	}
	if err1 != nil || err2 != nil || page < 1 || size < 1 || size > 50 {
		return 0, 0, false
	}
	return page, size, true
}

func health(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, 200, map[string]any{
		"status": "ok", "pool_capacity": store.PoolCapacity(), "pool_in_use": store.PoolInUse(),
	})
}

// listOrders is the slow path: 1 + 2*N queries for a page of N orders.
func listOrders(w http.ResponseWriter, r *http.Request) {
	page, size, ok := parsePage(r)
	if !ok {
		writeJSON(w, 400, map[string]string{"error": "invalid pagination"})
		return
	}
	before := store.QueryCount()
	orders, total := store.ListOrders(page, size)
	views := make([]OrderView, 0, len(orders))
	for _, o := range orders {
		cust, _ := store.CustomerByID(o.CustomerID) // N+1: one query per order
		items := store.ItemsByOrder(o.ID)           // N+1: one query per order
		name := ""
		if cust != nil {
			name = cust.Name
		}
		views = append(views, makeView(o, name, items))
	}
	writeJSON(w, 200, map[string]any{
		"orders": views, "page": page, "page_size": size, "total": total,
		"meta": map[string]any{"db_queries": store.QueryCount() - before},
	})
}

func orderDetail(w http.ResponseWriter, r *http.Request) {
	o, ok := store.OrderByID(r.PathValue("id"))
	if !ok {
		writeJSON(w, 404, map[string]string{"error": "order not found"})
		return
	}
	cust, _ := store.CustomerByID(o.CustomerID)
	items := store.ItemsByOrder(o.ID)
	name := ""
	if cust != nil {
		name = cust.Name
	}
	writeJSON(w, 200, makeView(o, name, items))
}

func renameCustomer(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Name string `json:"name"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Name == "" {
		writeJSON(w, 400, map[string]string{"error": "name required"})
		return
	}
	if !store.UpdateCustomerName(r.PathValue("id"), body.Name) {
		writeJSON(w, 404, map[string]string{"error": "customer not found"})
		return
	}
	writeJSON(w, 200, map[string]string{"id": r.PathValue("id"), "name": body.Name})
}

func main() {
	seed, _ := strconv.ParseInt(os.Getenv("SEED"), 10, 64)
	if os.Getenv("SEED") == "" {
		seed = 42
	}
	apiKey = os.Getenv("API_KEY")
	if apiKey == "" {
		apiKey = "demo-key"
	}
	store = NewStore(seed, 2) // undersized connection pool
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", auth(health))
	mux.HandleFunc("GET /orders", auth(listOrders))
	mux.HandleFunc("GET /orders/{id}", auth(orderDetail))
	mux.HandleFunc("PATCH /customers/{id}", auth(renameCustomer))
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	log.Printf("listening on :%s seed=%d", port, seed)
	log.Fatal(http.ListenAndServe(":"+port, mux))
}

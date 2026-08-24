# ShopFlow

ShopFlow is a full-stack e-commerce demo application: product catalog, cart,
checkout with Stripe payment intents, order history, and JWT authentication.

## Layout
- `server/` Express + TypeScript API (auth, products, cart, orders, payments)
- `web/` React storefront (catalog, cart drawer, checkout)
- `sql/schema.sql` PostgreSQL schema

## Known issues tracked in the backlog
- SHOP-401: expired access tokens return HTTP 500 instead of 401 from protected routes
- SHOP-412: checkout charges the customer before the order row is committed (double charge risk on retry)
- SHOP-388: discount rule duplicated between CartService and OrderService

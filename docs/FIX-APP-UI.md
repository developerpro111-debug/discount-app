# Fix: Preview opens Settings, app not in sidebar

## Why this happens

Your Partner app **Tier Discount** was created as **extension-only**:

```toml
application_url = "https://shopify.dev/apps/default-app-home"
```

That means:

- The discount **function** can work
- There is **no embedded React admin** (no CSV UI)
- Preview / install links open **Settings → Apps → Tier Discount** (the page you see)
- Nothing appears under the sidebar **Apps** section

## Fix (recommended): Create a new Partner app with App Home

Run in PowerShell **in your project folder** (interactive prompts):

```powershell
cd D:\shopify-app
shopify app config link
```

Answer:

1. Organization: **Abc Development**
2. Create this project as a new app? → **Yes, create it as a new app**
3. App name: **Tier Discount Admin** (or any new name)

Then **restore scopes** in `shopify.app.toml` (link may clear them):

```toml
scopes = "write_discounts,read_products,write_products"
```

Deploy and run:

```powershell
shopify app deploy --allow-updates
shopify app dev -s developer-app-20k4ryjq.myshopify.com
```

When you see **Ready**, press **`p`**.

Uninstall the old **Tier Discount** app from the dev store (Settings → Apps) and open the **new** app from **Apps** in the sidebar.

Admin URL pattern:

```text
https://admin.shopify.com/store/developer-app-20k4ryjq/apps/<your-new-handle>/app
```

Tier pricing UI: **Tier pricing** in the app nav (`/app/tiers`).

## Do NOT use

```powershell
shopify app dev --reset
```

This re-links the app and often resets `scopes = ""`, causing `write_products` errors.

## After the UI works

1. Open **Tier pricing** in the app to create the automatic discount (fixes **Functions: 0 active**).
2. Keep `shopify app dev` running while testing.

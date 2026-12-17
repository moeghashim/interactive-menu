# Angkor menu generator

Angkor turns one menu file into a voice menu site for a restaurant or café and publishes it on Cloudflare Pages. Guests browse, ask about dishes, and build an order by voice, typing, or tapping. When they finish, the site shows the order for the server. Nothing confirms or charges the order.

## Demo menus

| Menu | Theme | Highlights |
| --- | --- | --- |
| `menus/jevtore-burgers` | `burgers` | Six sample orders in different languages, burger photos that follow toppings, and customer reviews |
| `menus/jevtore-cafe` | `cafe` | Hot and iced drinks with milk, sugar, and caffeine choices, plus a spoken barista dialogue |
| `menus/jevtore-cantina` | `cantina` | Ingredient and allergy spotlight, halal, kosher, and allergen filters, and orders for each guest at a table |

## Commands

```bash
pnpm install
pnpm dev menus/jevtore-cafe           # run one menu locally with voice
pnpm generate menus/jevtore-cafe      # build it into dist/jevtore-cafe
pnpm deploy-menu menus/jevtore-cafe   # publish it at https://jevtore-cafe.pages.dev
pnpm check                            # type-check
pnpm test                             # replay every sample order
```

Voice needs `GEMINI_API_KEY`, in `.dev.vars` for `pnpm dev` and in the environment for `pnpm deploy-menu`, which stores it as a Pages secret. `TYPESAFE_API_KEY` turns on TypeSafe Jev for understanding orders. Without it, the site matches orders against the words in the menu file and shows "Local Demo". Deploying also needs Wrangler signed in to Cloudflare, or `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.

## Making a menu

Create `menus/<slug>/menu.json` and put the photos in `menus/<slug>/photos`. The format is the `MenuFile` type in [shared/menuFile.ts](./shared/menuFile.ts):

- `theme`: `burgers`, `cafe`, or `cantina`.
- `restaurant`: slug (also the Pages project name), name, currency, headline, and optional staff label, greeting, and hint.
- `sections`: each with a kind. `featured` items get large cards in the burgers theme, `side` and `drink` items get strips, and `course` sections list dishes in the cantina theme.
- `items`: name, price, photo, and description, plus optional option groups with their default choice, extras, photo variants, dietary rules, allergens, ingredients, and reviews.
- `optionGroups`, `extras`, `dietaryRules`, `allergens`: shared lists that items refer to by id. `aliases` lists other words guests use for a choice, in any language.
- `demos`: sample conversations the header plays back.

Leave an item's `photo` empty and `pnpm dev`, `generate`, or `deploy-menu` draws one with Gemini (`gemini-3.1-flash-image`), studio-lit on black, saves it as `photos/<item-id>-generated.jpg`, and writes that name into `menu.json`.

`pnpm generate` checks that every reference in the file points at something that exists.

See [AGENTS.md](./AGENTS.md) for how the code fits together.

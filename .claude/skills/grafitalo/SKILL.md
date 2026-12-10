---
name: grafitalo
description: Turn an idea, story or explanation into a Grafito session file (.json) that the app imports and draws as a hand-drawn board, with the narrative as step-by-step subtitles. Use when the user runs /grafitalo or asks to "grafitar" an idea.
user-invocable: true
argument-hint: "<the idea or narrative to draw>"
---

# grafitalo

Turn the user's idea into a **Grafito live session record** (version 3): the only file Grafito imports. The board is never described with coordinates. The file holds **ops** (the same tool calls Claude makes in live mode), grouped into **requests**, one per beat of the story. On import, Grafito replays every op, lays the board out and draws it. In Script mode ("Guion" → "Abrir una sesión") the same file plays back step by step, with each request's `batch` as the subtitle. So the narrative lives in `batch`, and the drawing lives in `ops`.

## Workflow

1. **Understand the idea.** If the input (`$ARGUMENTS` or the conversation) is too thin to draw without inventing parts, ask at most 2 short questions (what the main pieces are, what order things happen in). Never invent components, steps or numbers the user did not give; if a detail is missing, leave it out or mark it with `mark_question`.
2. **Pick the language** of the user's text. Labels and `batch` are written in that language. `speechLang`: `es-MX`, `es-CL`, `es-AR` or `es-ES` for Spanish (use `es-MX` unless the user's variant is known), `en-US` for English. No other value.
3. **Split the narrative into beats** of 1 to 3 sentences, in the order a speaker would tell it. Each beat is one request: its `batch` is the sentence(s), its `ops` draw only what that sentence says. 3 to 10 requests is the usual range.
4. **Choose one zone per topic** and its kind (table below). Several zones are fine when the idea has several topics (a process plus its architecture plus a timeline).
5. **Write the ops** following the rules below. End every request with `update_summary`.
6. **Write the file** as `<slug>.grafito.json` (in the current directory unless the user says where), fill the header, and **validate** it (see Validation). Fix every error and re-run until it passes.
7. **Tell the user** in 2 lines: the file path, and how to open it: "En vivo" → Importar (upload icon in the left toolbar), or "Guion" → "Abrir una sesión" to play it with subtitles.

## File format

```jsonc
{
  "version": 3,                         // literal 3
  "appMode": "live",                    // always "live"
  "id": "grafitalo-<slug>",             // ^[A-Za-z0-9_-]{1,64}$ (becomes a file name)
  "startedAt": 1797000000000,           // epoch ms; use the current time
  "updatedAt": 1797000060000,           // >= startedAt
  "model": "claude-sonnet-5-5",         // keep this value
  "shape": "auto",                      // keep "auto"
  "speechLang": "es-MX",                // es-MX | es-CL | es-AR | es-ES | en-US
  "summary": "...",                     // = the text of the LAST update_summary
  "requests": [ /* one per beat, see below */ ],
  "transcript": [ { "text": "<batch of request 1>", "at": 1797000000000 } /* one per request */ ],
  "totals": { "requests": 0, "costUsd": 0, "medianVoiceFirstMs": null }  // requests = requests.length
}
```

Each request:

```jsonc
{
  "n": 1,                               // 1, 2, 3... in order
  "model": "claude-sonnet-5-5",
  "promptVersion": 4,
  "mode": "content",                    // always "content"
  "batch": "The sentence(s) of this beat, as the speaker would say them.",
  "startedAt": 1797000000000,           // increasing, e.g. +10000 per request
  "firstOpMs": null, "voiceFirstMs": null, "totalMs": null,
  "ops": [ { "name": "<op>", "input": { /* see Ops */ } } ],
  "warnings": [],
  "usage": { "input": 0, "cacheRead": 0, "cacheWrite": 0, "output": 0 },
  "costUsd": 0
}
```

Do not add fields that are not shown here: every op input is strict and an unknown key makes the op fail.

## Choosing the zone kind

Pick the kind from the structure of the idea, in this order:

| The idea is... | kind | Element ops |
| --- | --- | --- |
| a quantity that changes along an axis, thresholds, capacity, % | `scale` | `add_mark`, `set_level` |
| something that repeats in a loop (lifecycle, sprint, PDCA) | `cycle` | `add_stage` |
| 3+ events or phases over time, or a duration that matters | `timeline` | `add_event`, `add_span` |
| only "before / now" with no real duration | `compare` (left_title "Antes", right_title "Ahora") | `add_item` with `column` |
| steps in order, with decisions | `flow` | `add_step`, `add_decision` |
| components that talk to each other (architecture) | `system` | `add_component` |
| two options side by side | `compare` | `add_item` with `column` |
| an enumeration (issues, requirements, to-dos) | `list` | `add_item` |
| categories with subcategories, types and their outcomes | `tree` | `add_branch` |
| tables, entities, fields, "a user has many orders" | `data` | `add_entity`, `set_fields`, `relate` |
| a loose brainstorm with no other structure | `mindmap` (last resort) | `add_node` |

An element only fits its own zone kind (a step only in a flow, a component only in a system, an item in list or compare, and so on). The wrong pairing is rejected.

## Ops

`id`, `zone`, `from`, `to`, `target`, `parent`, `after` and required text must not be empty or blank. `?` marks an optional field.

**Zones**
- `create_zone {id, kind, title, left_title?, right_title?, min_label?, max_label?, center_label?, direction?, place?}`
  - `left_title`/`right_title`: compare only. `min_label`/`max_label`: scale only (defaults "0%"/"100%"). `center_label`: cycle only (what cycles).
  - `direction`: flow, system and data only. `"horizontal"` (left to right) for a sequence or a request passing through components one after another; `"vertical"` (top to bottom) for layers or a fan-out of peers (users over frontend over services over data). Omit it when the meaning does not decide.
  - `place: {relation: "right_of" | "below", of: <zone id>}` to sit a zone next to a related one. The zone it names must already exist.

**Elements**
- `add_step {zone, id, label, icon?, after?, service?}` (flow). `after` = id of the previous element in the same zone; it draws the arrow. `icon` = one emoji.
- `add_decision {zone, id, question, after?, service?}` (flow). Its branches are drawn afterwards with `connect` and a label ("sí"/"no").
- `add_component {zone, id, label, type, icon?, service?}` (system). `type`: `actor` (person), `client` (browser or phone), `service`, `database`, `queue`, `storage` (bucket, folder), `external` (third party, dotted cloud).
- `add_node {zone, id, label, parent?}` (mindmap). No parent = the central idea.
- `add_item {zone, id, text, column?}` (list, compare). `column`: `"left"` | `"right"`, compare only.
- `add_branch {zone, id, label, parent?, note?}` (tree). No parent = a root. Parents before children.
- `add_mark {zone, id, at, label, note?, tone?}` (scale). `at`: 0 to 100. `tone`: `neutral` | `warn` | `danger` | `ok`. Use the same unit as min/max labels; no mark that repeats an end of the bar.
- `set_level {zone, at, label?}` (scale). Fills the bar up to `at`.
- `add_stage {zone, id, label, note?, after?}` (cycle). Stages go clockwise in order; the last returns to the first by itself.
- `add_event {zone, id, label, when?, note?, at?}` (timeline). `when` = a date or short tag ("Enero", "2024", "Antes"). `at` (0 to 100) only if the proportion matters; without it, events are spread evenly.
- `add_span {zone, id, from, to, label, tone?}` (timeline). A brace under the axis; `from < to`, both 0 to 100.
- `add_entity {zone, id, name, fields?}` (data). `fields`: up to 20 of `{name, type?, key?}`, primary key first; `key`: `"pk"` | `"fk"`; `type` only if said.
- `set_fields {id, fields}`: replaces an entity's whole field list.
- `relate {id, from, to, cardinality, label?}` (data, entity to entity). `cardinality`, read from `from` to `to`: `one_to_one` | `one_to_many` | `many_to_one` | `many_to_many`. "A user has many orders" = from user, to order, `one_to_many`. A many-to-many through a join table is that table as its own entity with two relations.

**Connections and marks**
- `connect {id, from, to, label?, style?, both_ways?}`: an arrow between any two elements, in the same zone or across zones. `style: "dashed"` = optional, asynchronous or weak. `from` and `to` must differ. Do not repeat an arrow that `after` or `parent` already draws.
- `emphasize {target, style}`: `circle` | `underline` | `star`, for what the speaker stresses ("lo clave", "ojo").
- `mark_question {target, text?}`: a hand-drawn "?" for a doubt or an undecided point.
- `add_callout {id, target, text}`: a short handwritten note with an arrow. Sparingly, only for a concrete detail.

**Edits** (use them when the narrative corrects itself: "no, mejor...")
- `update_label {id, label}`, `update_text {id, field, value}` (`field`: `label` | `note` | `text` | `when`; empty value removes an optional text), `delete {id}`, `move_to_zone {id, zone}`.

**Icons (AWS only)**
- `service` on add_step / add_decision / add_component, or `set_service {id, service}`. Only when the user names the AWS service. Valid ids: `lambda ec2 ecs eks fargate s3 efs dynamodb rds aurora elasticache api-gateway cloudfront route-53 vpc elb sqs sns eventbridge step-functions appsync cognito iam kms secrets-manager waf cloudwatch cloudformation cloudtrail kinesis athena glue redshift opensearch bedrock sagemaker codepipeline codebuild amplify ses`. Generic words ("una base de datos", "una cola") get no icon. Non-AWS products (Stripe, PostgreSQL) are plain labels.

**Summary**
- `update_summary {text}`: last op of every request; 1 to 2 sentences of everything so far, not only the new beat.

## Rules

- **Faithful, not creative.** Draw only what the narrative says. Missing details stay out or get `mark_question`.
- **One id space.** Zones, elements, connections and callouts share it. Ids are short lowercase slugs, unique in the whole file (`c_api_db` style for connections). Never reuse an id for a new thing.
- **Order matters.** A zone before its elements; an element before anything that points at it (`after`, `parent`, `connect`, `emphasize`, `place`); parents before children. Ops apply one by one from an empty board.
- **Labels**: 2 to 5 words, no final period, in the user's language. Questions in decisions end with "?".
- **Cross-zone links**: when a step uses a component of another zone, `connect` them (dashed if async or optional). When a new zone explains an element of another zone, connect that element to the new zone's first element.
- **Batch = the narrative.** Natural sentences, as if spoken; they are what the replay shows. Each request draws only its own beat.
- **No layout hacks.** No coordinates, no empty filler elements, no zones used as decoration. The board lays itself out.
- **No architect-mode ops** (`say`, `add_group`, `propose`, `assess_pillar`...): they are refused in a live record.

## Validation

In a Grafito checkout, from the repo root (needs `pnpm install` once):

```bash
apps/server/node_modules/.bin/tsx .claude/skills/grafitalo/validate.ts <file.json>
```

It reads the file the way the app does (`parseRecord`, `parseOp` per op with every catalog on, `applyOp` from an empty board) and prints every op that would be skipped. Any `error:` line means the app will drop that op on import: fix it and run again. `note:` lines are advice.

Outside the repo, check by hand: header fields and types exactly as above; every op name and field from the Ops list (no extra keys); every referenced id defined earlier; each element in a zone of its kind; `totals.requests` equals the number of requests; `summary` equals the last `update_summary`.

## Full example

Idea: an online store. Checkout with a stock check, its architecture, and a three-phase launch. Four beats, three zones (flow, system, timeline), a cross-zone dashed arrow, a decision with yes/no branches, an emphasis, a callout and an open question. This exact file passes the validator and imports cleanly (`example.json` next to this file).

```json
{
  "version": 3,
  "appMode": "live",
  "id": "grafitalo-tienda-online",
  "startedAt": 1797000000000,
  "updatedAt": 1797000060000,
  "model": "claude-sonnet-5-5",
  "shape": "auto",
  "speechLang": "es-MX",
  "summary": "Una compra en la tienda pasa por carrito, stock y pago; la API encola el pedido y un worker lo guarda en PostgreSQL y cobra con Stripe. Lanzamiento en tres fases durante el primer trimestre.",
  "requests": [
    {
      "n": 1, "model": "claude-sonnet-5-5", "promptVersion": 4, "mode": "content",
      "batch": "El cliente arma su carrito y, antes de pagar, revisamos si hay stock.",
      "startedAt": 1797000000000, "firstOpMs": null, "voiceFirstMs": null, "totalMs": null,
      "ops": [
        { "name": "create_zone", "input": { "id": "compra", "kind": "flow", "title": "Proceso de compra", "direction": "horizontal" } },
        { "name": "add_step", "input": { "zone": "compra", "id": "carrito", "label": "Arma el carrito", "icon": "🛒" } },
        { "name": "add_decision", "input": { "zone": "compra", "id": "stock", "question": "¿Hay stock?", "after": "carrito" } },
        { "name": "update_summary", "input": { "text": "El cliente arma su carrito y se revisa el stock antes de pagar." } }
      ],
      "warnings": [], "usage": { "input": 0, "cacheRead": 0, "cacheWrite": 0, "output": 0 }, "costUsd": 0
    },
    {
      "n": 2, "model": "claude-sonnet-5-5", "promptVersion": 4, "mode": "content",
      "batch": "Si hay stock, paga y le confirmamos el pedido; si no, le avisamos. Lo clave es no cobrar sin stock.",
      "startedAt": 1797000010000, "firstOpMs": null, "voiceFirstMs": null, "totalMs": null,
      "ops": [
        { "name": "add_step", "input": { "zone": "compra", "id": "pago", "label": "Paga el pedido" } },
        { "name": "add_step", "input": { "zone": "compra", "id": "confirma", "label": "Pedido confirmado", "after": "pago" } },
        { "name": "add_step", "input": { "zone": "compra", "id": "aviso", "label": "Avisa sin stock" } },
        { "name": "connect", "input": { "id": "c_stock_si", "from": "stock", "to": "pago", "label": "sí" } },
        { "name": "connect", "input": { "id": "c_stock_no", "from": "stock", "to": "aviso", "label": "no" } },
        { "name": "emphasize", "input": { "target": "stock", "style": "circle" } },
        { "name": "update_summary", "input": { "text": "Una compra pasa por carrito y stock; con stock se paga y se confirma, sin stock se avisa al cliente." } }
      ],
      "warnings": [], "usage": { "input": 0, "cacheRead": 0, "cacheWrite": 0, "output": 0 }, "costUsd": 0
    },
    {
      "n": 3, "model": "claude-sonnet-5-5", "promptVersion": 4, "mode": "content",
      "batch": "Por dentro, el navegador llama a la API, que deja el pedido en una cola; un worker lo guarda en PostgreSQL y cobra con Stripe.",
      "startedAt": 1797000020000, "firstOpMs": null, "voiceFirstMs": null, "totalMs": null,
      "ops": [
        { "name": "create_zone", "input": { "id": "arq", "kind": "system", "title": "Arquitectura", "direction": "horizontal", "place": { "relation": "below", "of": "compra" } } },
        { "name": "add_component", "input": { "zone": "arq", "id": "web", "label": "Navegador", "type": "client" } },
        { "name": "add_component", "input": { "zone": "arq", "id": "api", "label": "API de pedidos", "type": "service" } },
        { "name": "add_component", "input": { "zone": "arq", "id": "cola", "label": "Cola de pedidos", "type": "queue" } },
        { "name": "add_component", "input": { "zone": "arq", "id": "worker", "label": "Worker", "type": "service" } },
        { "name": "add_component", "input": { "zone": "arq", "id": "db", "label": "PostgreSQL", "type": "database" } },
        { "name": "add_component", "input": { "zone": "arq", "id": "stripe", "label": "Stripe", "type": "external" } },
        { "name": "connect", "input": { "id": "c_web_api", "from": "web", "to": "api", "label": "HTTPS" } },
        { "name": "connect", "input": { "id": "c_api_cola", "from": "api", "to": "cola", "label": "encola" } },
        { "name": "connect", "input": { "id": "c_cola_worker", "from": "cola", "to": "worker" } },
        { "name": "connect", "input": { "id": "c_worker_db", "from": "worker", "to": "db", "label": "guarda" } },
        { "name": "connect", "input": { "id": "c_worker_stripe", "from": "worker", "to": "stripe", "label": "cobra" } },
        { "name": "connect", "input": { "id": "c_pago_api", "from": "pago", "to": "api", "style": "dashed" } },
        { "name": "add_callout", "input": { "id": "n_reintentos", "target": "stripe", "text": "Reintenta si falla" } },
        { "name": "update_summary", "input": { "text": "Una compra pasa por carrito, stock y pago; la API encola el pedido y un worker lo guarda en PostgreSQL y cobra con Stripe." } }
      ],
      "warnings": [], "usage": { "input": 0, "cacheRead": 0, "cacheWrite": 0, "output": 0 }, "costUsd": 0
    },
    {
      "n": 4, "model": "claude-sonnet-5-5", "promptVersion": 4, "mode": "content",
      "batch": "Lo lanzamos en tres fases: beta cerrada en enero, pagos reales en febrero y apertura en marzo. Todavía no sabemos si la beta dura un mes.",
      "startedAt": 1797000030000, "firstOpMs": null, "voiceFirstMs": null, "totalMs": null,
      "ops": [
        { "name": "create_zone", "input": { "id": "plan", "kind": "timeline", "title": "Lanzamiento", "place": { "relation": "right_of", "of": "compra" } } },
        { "name": "add_event", "input": { "zone": "plan", "id": "beta", "label": "Beta cerrada", "when": "Enero" } },
        { "name": "add_event", "input": { "zone": "plan", "id": "pagos", "label": "Pagos reales", "when": "Febrero" } },
        { "name": "add_event", "input": { "zone": "plan", "id": "apertura", "label": "Apertura pública", "when": "Marzo" } },
        { "name": "mark_question", "input": { "target": "beta", "text": "¿Dura un mes?" } },
        { "name": "update_summary", "input": { "text": "Una compra en la tienda pasa por carrito, stock y pago; la API encola el pedido y un worker lo guarda en PostgreSQL y cobra con Stripe. Lanzamiento en tres fases durante el primer trimestre." } }
      ],
      "warnings": [], "usage": { "input": 0, "cacheRead": 0, "cacheWrite": 0, "output": 0 }, "costUsd": 0
    }
  ],
  "transcript": [
    { "text": "El cliente arma su carrito y, antes de pagar, revisamos si hay stock.", "at": 1797000000000 },
    { "text": "Si hay stock, paga y le confirmamos el pedido; si no, le avisamos. Lo clave es no cobrar sin stock.", "at": 1797000010000 },
    { "text": "Por dentro, el navegador llama a la API, que deja el pedido en una cola; un worker lo guarda en PostgreSQL y cobra con Stripe.", "at": 1797000020000 },
    { "text": "Lo lanzamos en tres fases: beta cerrada en enero, pagos reales en febrero y apertura en marzo. Todavía no sabemos si la beta dura un mes.", "at": 1797000030000 }
  ],
  "totals": { "requests": 4, "costUsd": 0, "medianVoiceFirstMs": null }
}
```

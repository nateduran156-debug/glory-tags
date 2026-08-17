# Glory Group Control Bot

A focused Discord bot for managing Roblox group `35914267` and processing
join requests for Roblox group `997989226`.

## Commands

### Glory group `35914267`

- `/glory-blue username` — assigns the blue Glory tag
- `/glory-pink username` — assigns the pink Glory tag
- `/glory-purple username` — assigns the purple Glory tag
- `/glory-009 username` — assigns the 009 Glory tag
- `/hmm username` — assigns the exact Roblox role at rank `250`
- `/rolecheck username` — checks the current Glory role
- `/roles` — lists Glory roles
- `/tag-wipe username` — resets a user to the base Glory role
- `/glory-panel` — posts the persistent interactive tag panel

### Pending-request group `997989226`

- `/pending` — lists pending join requests
- `/accept username` — accepts one join request
- `/acceptall` — accepts every pending join request

### Bot administration

- `/set-cookie cookie` — owner-only Roblox cookie setup
- `/whitelist-admin action user` — add or remove a Discord admin
- `/whitelist-row` — list whitelisted Discord admins
- `/blacklist action username` — add or remove a Roblox username
- `/blacklist-row` — list blacklisted Roblox usernames

All Roblox role-changing and join-request commands require either a configured
owner or a Discord user added through `/whitelist-admin`. The blacklist is
checked before `/hmm` and `/tag-wipe`.

## Glory panel flow

An admin runs `/glory-panel` in the channel where the panel should live. The
command removes older panel messages in that channel before posting the current
one. The panel message stays in that channel. A user presses **req**, sends the Roblox
username, sees the available `009 [TAG]`, `BLUE [TAG]`, `PINK [TAG]`, and
`PURPLE [TAG]` tags, and sends the exact displayed role name. The bot applies
the role, then deletes the temporary request messages and bot response embeds
after 20 seconds. Only the panel message remains.

The bot needs these Discord permissions in the panel channel:

- View Channel
- Send Messages
- Embed Links
- Manage Messages

The **Message Content Intent** must also be enabled in the Discord Developer
Portal because the panel reads the two short user messages.

## Setup

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env`.
4. Set `DISCORD_BOT_TOKEN` and `DISCORD_CLIENT_ID`.
5. Optionally set `DISCORD_GUILD_ID` for instant command registration.
6. Start the bot with `npm start`.
7. An owner should run `/set-cookie` in Discord before using Roblox write actions.

The bot only registers the commands listed above. It does not import the
original command folders or run a background snipe loop.

## Railway deployment

This ZIP is configured as a Railway worker service. It does not need a web
server or a `PORT` variable.

1. Create a Railway service from this project.
2. Add these Railway variables:
   - `DISCORD_BOT_TOKEN`
   - `DISCORD_CLIENT_ID`
   - `OWNER_IDS` (optional; comma-separated Discord IDs)
   - `DISCORD_GUILD_ID` (optional; registers commands instantly in one server)
   - `ROBLOX_COOKIE` (recommended Railway secret for Roblox write access)
3. Deploy. Railway runs `npm start`, registers the exact command list, and then
   starts the bot.
4. For whitelist and blacklist data to survive redeploys, attach a Railway
   Volume mounted at `/app/data` and set `DATA_DIR=/app/data`.

Enable the Discord **Message Content Intent** before using `/glory-panel`.

If no Volume is attached, the bot still runs, but locally stored whitelist and
blacklist data can reset when Railway recreates the service. The
`ROBLOX_COOKIE` environment variable avoids losing Roblox access on a restart.
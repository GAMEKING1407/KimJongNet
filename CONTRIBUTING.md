# Contributing to *KimJongNet*

Thanks for wanting to help improve **KimJongNet**! Whether you are adding new games or building features, follow the steps below to submit your changes.

## How to Add Games

1. **Find a clean game link:** Make sure the URL loads the game directly without extra wrappers or intrusive ads.
2. **Edit the games list:** Open [`active/json/games.json`](https://github.com/GAMEKING1407/KimJongNet/blob/main/active/json/games.json) and click the pencil icon (Edit this file) to automatically create a fork.
3. **Add your game entry:** Append your game using this exact JSON format (remember to add a comma `,` after the previous closing brace `}`):

```json
  {
    "name": "Your Game Name",
    "url": "https://link-to-working-game.com"
  }
```

4. **Submit your changes:** Commit the update and open a **Pull Request (PR)** targeting the `main` branch.

## Contributing Code & Features

1. **[Fork this repository](https://github.com/GAMEKING1407/KimJongNet/fork)** to your own GitHub account.
2. **Clone your fork locally:**
   ```bash
   git clone https://github.com
   cd KimJongNet
   ```
3. **Install dependencies using Bun:**
   ```bash
   bun install
   ```
4. **Create a new branch** for your feature or bug fix:
   ```bash
   git checkout -b feature/your-feature-name
   ```
5. **Test locally** using `bun run start` to make sure everything works cleanly without console or server errors.
6. **Push and open a Pull Request:** Push your branch to your fork and submit a PR to `GAMEKING1407/KimJongNet`.

## Guidelines & License

* **Give Credit:** If you fork or host your own version of this project, please credit **GAMEKING1407/KimJongNet** and keep your changes open-source under the terms of the **AGPL-3.0 License**.
* **Keep PRs Focused:** Submit separate pull requests for unrelated features or game additions so they are easier to review.

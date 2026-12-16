# Contributing to *KIMJONGNET*

Thanks for wanting to help!

## How to add games!

1. First, get a game link—make sure the link is just the game (no ads or extra UI).
2. Second, edit [`active/json/games.json`]([https://github.com/gameking1407/kimjongnet](https://github.com/GAMEKING1407/KimJongNet/blob/main/active/json/games.json)) (click the pencil icon on GitHub to fork and edit it).
3. Make sure you add the JSON in this exact structure (and don't forget the comma after the previous game!):

```json
  {
    "name": "Your Game Name",
    "url": "https://link-to-working-game.com"
  }
```

4. Commit your changes and open a **Pull Request (PR)**!

## Other

If you want to add more code or new features, [Fork this Repo](https://github.com/GAMEKING1407/KimJongNet/fork) and run these commands:

1. **Clone Locally:**
   ```bash
   git clone https://github.com/GAMEKING1407/KimJongNet
   cd KimJongNet
   ```

2. **Install dependencies:**
   ```bash
   bun install
   ```

3. **Create a new branch** for your feature or fix:
   ```bash
   git checkout -b feature/your-feature-name
   ```

4. **Make your changes and test locally** to ensure everything runs without errors.

5. **Push your branch and open a Pull Request** against the `main` branch of `GAMEKING1407/KimJongNet`.

## Rules

* Don't rebrand my site without permission.

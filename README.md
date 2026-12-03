# Styailer — MVP

**Your closet, finally working for you.**

Styailer is a wardrobe assistant for young people in Baku. This MVP is a frontend-only web app. There's no backend, and all data is saved in your browser with `localStorage`.

## Features
- **Digital closet:** add clothes with a photo, type, colour, style and warmth. The app guesses the colour from the photo. You can also load a sample closet with one tap.
- **Daily outfit:** the app suggests an outfit based on Baku's live weather (from Open-Meteo) and your plans for the day (casual, uni/work or event). It favours items you rarely wear.
- **Outfit swaps:** don't like the suggestion? Swap for another look from your own closet.
- **Shopping mode:** pick the type and colour of an item you're thinking of buying, and see how many new outfits it would unlock with what you already own.
- **Fitting room:** a 3D mannequin you can rotate. Pick clothes from your closet and it puts them on, layer by layer. Built with Three.js (bundled in the repo).
- **Style insights:** see which items you've never worn, your colour mix, and your most-worn pieces.

## Run locally
Open `index.html` in any browser. No build step is needed.

## Deploy
The app is hosted with GitHub Pages from the `main` branch, root folder.

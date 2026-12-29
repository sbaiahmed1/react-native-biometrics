# Design of the example app

## Product

The example app of `@sbaiahmed1/react-native-biometrics`. Developers open it to try the main calls of the library on a real device and to read what comes back. It also plays a short sequence by itself, which is recorded for the promo film.

- Platforms: iOS and Android, in the system's light or dark appearance.
- Brand object: the fingerprint mark of the docs site (`website/static/img/logo.svg`), and its blue.
- Must stay: every call in the list of features stays reachable, only one call runs at a time, change detection keeps listening on another section, and the showreel keeps its steps and its clock.
- Forbidden: a call or a result the library does not have.
- Features that exist, each with a control in the app:
  - Sensor: `isSensorAvailable()`, with strong or weak biometrics.
  - Prompts: `simplePrompt()` and `authenticateWithOptions()`, with a fallback to the passcode or the screen lock, strong or weak biometrics.
  - Keys: `createKeys()`, `createKeysWithOptions()`, `deleteKeys()`, `getAllKeys()`, `keyExists()`, `getPublicKey()`, `getKeyAttributes()`, `validateKeyIntegrity()`, `isKeyValid()`, `configureKeyAlias()`, `getDefaultKeyAlias()`.
  - Signatures: `verifyKeySignature()`, `sign()` without a prompt, `validateSignature()`, and `signWithOptions()` in the showreel.
  - Changes: `startBiometricChangeDetection()`, `stopBiometricChangeDetection()`, `subscribeToBiometricChanges()`, `unsubscribeFromBiometricChanges()`.
  - Debug: `getDiagnosticInfo()`, `runBiometricTest()`, `getDeviceIntegrityStatus()`, `setDebugMode()`, `configureLogger()`, `logger`.

## Direction

A white instrument, near black at night, built around one object you press: the library's fingerprint mark as ink ridges on a disc of the docs blue. Every answer comes back in heavy system type with its raw fields in monospace on an ink console, and the blue stays on the one object being worked on.

Line: ground white or near black, accent `#3578e5` with ink on it, faces system display and system monospace, focal the sensor disc, motion the ridge scan.

## Motifs

- The section titles are the navigation: four words at display size in one row, and the sections swipe sideways. The end of the title before the current one and the start of the title after it stay in view.
- A sensor disc in the accent with the fingerprint ridges in ink.
- A key card in the accent with the key type at display size.
- An ink console at the bottom of the screen for the latest result.
- Key tags as stickers: a pale tile with a white border, turned a few degrees.
- Monospace for every call name and every value that came back.
- Ink pills for primary actions.
- The ridge scan: the ridges of the mark draw from the centre outward.

## Will not

- Draw a tab bar by hand at the bottom of the screen.
- Show a result in an alert.
- Use an emoji as an icon.
- Outline every card, or put a shadow under a row or a card.
- Colour an action title with the accent.
- Use a gradient, a glow or an all-caps label.
- Show a feature the library does not have.

## Surfaces

| Surface | Purpose | Focal object |
| --- | --- | --- |
| Authenticate | operate | The sensor disc |
| Keys | operate | The key card |
| Changes | operate | The listener card |
| Debug | operate | The self-test card |
| Result console | read | The verdict line |
| Showreel | experience | The sensor disc and the verdict |

## Rulings

None yet.

## Tokens

Sheet: design.resolver.json

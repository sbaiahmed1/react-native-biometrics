# Sources of the demo film

`../demo-x.mp4` is rendered from these files with the `promo-media` tools. Nothing in it is edited by hand.

| File | What it is |
| --- | --- |
| `film.html` | The film. It draws one frame for any second, from the frames of the take. |
| `take-light.mp4` | The recording of the example app on the iOS simulator, in the light appearance. |
| `dark.jpg` | Frame 1200 of the same recording, after the app changed to the dark appearance, for the night scene. |
| `soundtrack.py` | Writes the soundtrack, with a bell at each scene change. |

## Render it again

`$WORK` is a working folder outside the repository, and `$TOOLS` is the `scripts` folder of the `promo-media` skill.

```sh
sh "$TOOLS/build.sh" "$WORK/bin"
mkdir -p "$WORK/light"
"$WORK/bin/frames" take-light.mp4 "$WORK/light" 30 720 0 43
cp dark.jpg "$WORK/dark.jpg"
node "$TOOLS/render.mjs" film.html "$WORK" "$WORK/out"
"$WORK/bin/encode" "$WORK/out" "$WORK/silent.mp4" 30 744
python3 soundtrack.py "$WORK/sound.wav"
"$WORK/bin/mux" "$WORK/silent.mp4" "$WORK/sound.wav" ../demo-x.mp4
```

The film is 24.8 seconds at 30 frames a second, which is 744 frames. When a scene time changes in `film.html`, change `BELLS` and `LENGTH` in `soundtrack.py` to match.

## Cut the GIF again

`../demo.gif` is the picture at the top of the repository's README. It is cut from the film at 12 frames a second and 900 pixels wide. The last argument starts the loop 1.5 seconds in, so the first frame is the title card.

```sh
"$WORK/bin/gif" ../demo-x.mp4 ../demo.gif 12 900 0 24.8 0 0 1.5
```

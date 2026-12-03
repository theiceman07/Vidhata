# Saved demo outputs

The screens at `/demo/frozen` (demo flag only) render the `*.json` files in this folder, in the shape
the backend's `scripts/freeze_demo.py` writes. They are read when the site is built.

Only `sample_synthetic.json` is committed: a hand-written stand-in. **This repository is public.**
Real saved outputs stay on the demo machine; git ignores every other file here. Copy them in before
building the demo. A deploy from git will not contain them.

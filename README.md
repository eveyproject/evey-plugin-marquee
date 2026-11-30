# 🎞️ Marquee

**A living cinema poster wall on your Evey home screen, built from your own library. Can't decide what to watch? Spin the roulette.**

![The poster wall on the home screen](docs/home.webp)

## What it does

- 🖼️ **A wall of your own posters** that slowly drifts on the home screen, under a row of marquee lights.
- 👆 **Hover a poster** to see its title, **click it** to open the film.
- 🎰 **"Tonight, what are we watching?"** spins a roulette that lands on one of your titles. Click **Watch now**, or let it open the film by itself a few seconds later. Not convinced? **Spin again**, or **Cancel** to go back to the wall.
- 👀 **Everyone sees their own wall**: only what that profile is allowed to watch.

![The roulette has picked a film](docs/pick.webp)

## Install

1. In Evey, open **Admin > Plugins** and click **Install Plugin**.
2. Choose **From URL** and paste `https://github.com/eveyproject/evey-plugin-marquee`.
3. The preview says it is **Signed by Evey project**. Click **Install**.

The wall shows up on everyone's home screen right away. There is nothing to set.

## What it can see and do

| | |
|---|---|
| ✅ Reads | the titles and posters of the libraries the person looking can see |
| ❌ Never | connects to the internet, stores anything, or sees what the profile is not allowed to watch |

## Questions

**Can I hide it for one profile?** Yes, with **Customize** at the top of the home screen.

**The wall is empty.** Add films or series to a library: the wall lights up with their posters.

**Does it work on a phone or a TV?** Yes. A phone and a TV get fewer posters than a computer, a TV gets one row of bigger ones you can browse with the remote, so it stays light on small devices. The wall stops moving for people who asked their system for reduced motion.

<details>
<summary><b>For developers</b></summary>

- Permission `public`: titles and posters through the host bridge. Slot: `home.section`.
- The wall is plain DOM moved by CSS animations, no WebGL. The poster images come through `evey.media.poster` as `data:` URLs, so the sandbox never loads a remote image; a poster bigger than its card is shrunk once in a 2D canvas.
- How many posters a wall holds, and how many are fetched at once, depends on the surface the host reports (`web`, `mobile`, `tv`): see `src/domain/services/wallPlan.ts`.

### Build and release

```sh
./scripts/build-zip.sh      # -> out/marquee-<version>.zip
```

The same commit always gives the same zip, so a rebuild can be compared with a published release byte for byte. To release, bump `version` in `plugin.yaml` and push a tag `v<version>`: the workflow builds, signs with the project key and publishes `marquee-<version>.zip`, its cosign signature and its sha256.

The Evey project key has the fingerprint `sha256:c29eb603b19d99a50f3fa6c94b7e92c41710779261e73e0fa31d53a78902e09a`. Compare it with the one the install preview shows before you trust it.

</details>

## License

MIT, see [LICENSE](LICENSE).

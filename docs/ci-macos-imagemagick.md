# CI: macOS ImageMagick

Native jobs need ImageMagick `convert` for [`bin/assets.sh`](../bin/assets.sh). Install is [`bin/ci-install-imagemagick.sh`](../bin/ci-install-imagemagick.sh).

| Runner | Install |
|--------|---------|
| Linux | `apt-get install imagemagick` |
| `macos-latest` (Apple Silicon) | Homebrew |
| `macos-15-intel` (legacy Yosemite DMG) | MacPorts |

Intel Homebrew has no bottles (since Sept 2026), so `brew install imagemagick` source-builds a large stack. MacPorts still publishes `darwin_24.x86_64` archives.

## Current Intel path

The MacPorts `.pkg` installer runs `selfupdate`, so the ports tree is current even if the script skips `port selfupdate`.

CI then runs:

```bash
sudo /opt/local/bin/port -N install ImageMagick
```

Without `-b`, MacPorts uses a binary archive when one exists and compiles that port when the archive is missing. `-b` aborts on a 404.

## Why pin ImageMagick alone does not work

MacPorts installs only the version in the current ports tree. `port install ImageMagick @…` aborts on a mismatch.

ImageMagick also does not name a jasper version. The chain is:

**ImageMagick → libraw → jasper**

A jasper bump rev-bumps `libraw`. ImageMagick can stay on the same version while its Intel `libraw` / `jasper` archives are still missing.

Example from 2026-12-30 (`macos-15-intel`, Sequoia):

| Port | Tree after the bump | Intel Sequoia archive |
|------|---------------------|------------------------|
| ImageMagick | `6.9.13-63_0` | present |
| libraw | `0.22.3_1` (was `_0`) | missing |
| jasper | `4.3.0_0` (was `4.2.9_0`) | missing |

The 1.37.2 job used `port -b` and died on `jasper` 4.3.0. The previous archives were still on the package server:

- `jasper-4.2.9_0.darwin_24.x86_64.tbz2`
- `libraw-0.22.3_0.darwin_24.x86_64.tbz2`

Bump commit: [a304b0a](https://github.com/macports/macports-ports/commit/a304b0a7bd76540dab9a9eb71af3ece79e20992b) (`jasper: update to 4.3.0, rev bump dependents`). Parent: `881c171ae9d3b167f855caf7ea485c205d9b06df`.

## Future freeze (not implemented)

Use this only if compiling missing archives becomes too slow or a source build fails. Freeze the **ports tree**, then install from the archives that match that tree.

1. Install the MacPorts `.pkg` as today (this selfupdates).
2. Clone [macports/macports-ports](https://github.com/macports/macports-ports) and check out a commit **before** the bump whose Intel archives are missing.
3. Confirm those archives exist for `darwin_24.x86_64` on [packages.macports.org](https://packages.macports.org/). For the 2026-12-30 gap, that is `jasper` 4.2.9 and `libraw` 0.22.3_0, i.e. parent `881c171ae9d3b167f855caf7ea485c205d9b06df`.
4. Index the local tree and point MacPorts at it with `nosync`, so a later `selfupdate` cannot replace it:

```bash
ports_dir="${RUNNER_TEMP:-/tmp}/macports-ports"
git clone https://github.com/macports/macports-ports.git "$ports_dir"
git -C "$ports_dir" checkout --detach 881c171ae9d3b167f855caf7ea485c205d9b06df
sudo /opt/local/bin/portindex "$ports_dir"
echo "file://${ports_dir} [default,nosync]" | sudo tee /opt/local/etc/macports/sources.conf
```

5. Install ImageMagick from that frozen tree. `-b` is usable again only after step 3 shows every needed Intel archive exists:

```bash
sudo /opt/local/bin/port -N install ImageMagick
```

The clone must be readable by the MacPorts build user. `$RUNNER_TEMP` is fine on GitHub-hosted runners; a home directory often is not.

When the missing archives appear, drop the freeze and return to the current tree.

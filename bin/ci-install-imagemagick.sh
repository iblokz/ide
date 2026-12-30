#!/usr/bin/env bash
# Install ImageMagick on GitHub-hosted macOS runners.
#
# Homebrew's python@3.15 (pulled in via meson for ImageMagick deps) cannot
# link over the runner image's existing Python 3.15 in /usr/local/bin, so
# `brew install imagemagick` can exit 1 after the keg is already built.
set -euo pipefail

have_convert() {
	command -v convert >/dev/null 2>&1
}

report_convert() {
	command -v convert
	convert -version
}

if have_convert; then
	report_convert
	exit 0
fi

if [ "$(uname -s)" != Darwin ]; then
	echo "ci-install-imagemagick.sh is for macOS Homebrew runners" >&2
	exit 1
fi

brew install imagemagick || true

if ! have_convert; then
	brew link --overwrite python@3.15 || true
	brew install imagemagick
fi

if ! have_convert; then
	echo "ImageMagick 'convert' is still missing after brew install" >&2
	exit 1
fi

report_convert

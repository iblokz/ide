#!/usr/bin/env bash
# Install ImageMagick on GitHub-hosted macOS runners.
#
# Intel runners have no Homebrew bottles (since Sept 2026), so brew compiles
# cmake/openssl/python/x265 from source. MacPorts still ships darwin x86_64
# archives; use those on x86_64 and keep Homebrew on Apple Silicon.
set -euo pipefail

MACPORTS_VERSION="${MACPORTS_VERSION:-2.12.7}"

have_convert() {
	command -v convert >/dev/null 2>&1
}

report_convert() {
	command -v convert
	convert -version
}

prepend_macports_path() {
	export PATH="/opt/local/bin:/opt/local/sbin:${PATH}"
	if [ -n "${GITHUB_PATH:-}" ]; then
		echo "/opt/local/bin" >> "$GITHUB_PATH"
		echo "/opt/local/sbin" >> "$GITHUB_PATH"
	fi
}

macports_pkg_codename() {
	case "$1" in
		11) echo BigSur ;;
		12) echo Monterey ;;
		13) echo Ventura ;;
		14) echo Sonoma ;;
		15) echo Sequoia ;;
		26) echo Tahoe ;;
		27) echo GoldenGate ;;
		*)
			echo "ci-install-imagemagick.sh: no MacPorts pkg mapping for macOS $1" >&2
			return 1
			;;
	esac
}

install_imagemagick_macports() {
	local major codename pkg url tmp
	prepend_macports_path

	if [ ! -x /opt/local/bin/port ]; then
		major="$(sw_vers -productVersion | cut -d. -f1)"
		codename="$(macports_pkg_codename "$major")"
		pkg="MacPorts-${MACPORTS_VERSION}-${major}-${codename}.pkg"
		url="https://github.com/macports/macports-base/releases/download/v${MACPORTS_VERSION}/${pkg}"
		tmp="${RUNNER_TEMP:-/tmp}/${pkg}"
		echo "Installing MacPorts ${MACPORTS_VERSION} from ${url}"
		curl -fsSL -o "$tmp" "$url"
		sudo installer -pkg "$tmp" -target /
	fi

	# The .pkg installer already runs selfupdate, so the ports tree is current.
	# No -b: use an archive when it exists, otherwise compile that port.
	# Binary-only freeze of the ports tree: docs/ci-macos-imagemagick.md
	sudo /opt/local/bin/port -N install ImageMagick
}

install_imagemagick_homebrew() {
	# python@3.15 (via meson) can fail to link over the runner's Python 3.15
	# even after ImageMagick itself is installed.
	brew install imagemagick || true

	if ! have_convert; then
		brew link --overwrite python@3.15 || true
		brew install imagemagick
	fi
}

if have_convert; then
	report_convert
	exit 0
fi

if [ "$(uname -s)" != Darwin ]; then
	echo "ci-install-imagemagick.sh is for macOS runners" >&2
	exit 1
fi

if [ "$(uname -m)" = x86_64 ]; then
	install_imagemagick_macports
else
	install_imagemagick_homebrew
fi

if ! have_convert; then
	echo "ImageMagick 'convert' is still missing after install" >&2
	exit 1
fi

report_convert

#!/bin/sh

set -e

REPO_OWNER="Shakalych"
REPO_NAME="awg-warpscout-daemon"
REPO_BRANCH="main"
REPO_TARBALL="https://github.com/${REPO_OWNER}/${REPO_NAME}/archive/refs/heads/${REPO_BRANCH}.tar.gz"
WARPSCOUT_INSTALL_URL="https://raw.githubusercontent.com/vernette/warpscout/master/install.sh"

TMP_SRC_DIR=""
cleanup() {
	if [ -n "$TMP_SRC_DIR" ] && [ -d "$TMP_SRC_DIR" ]; then
		rm -rf "$TMP_SRC_DIR"
	fi
}
trap cleanup EXIT INT TERM

if [ "$(id -u)" -ne 0 ]; then
	printf 'Error: install.sh must be run as root.\n' >&2
	exit 1
fi

download_to_stdout() {
	local url="$1"
	if command -v curl >/dev/null 2>&1; then
		curl -fsSL "$url"
	elif command -v wget >/dev/null 2>&1; then
		wget -qO- "$url"
	else
		printf 'Error: neither curl nor wget is available to download %s\n' "$url" >&2
		return 1
	fi
}

install_pkg() {
	local pkg="$1"
	if command -v apk >/dev/null 2>&1; then
		apk update >/dev/null 2>&1 || true
		apk add "$pkg"
	elif command -v opkg >/dev/null 2>&1; then
		opkg update >/dev/null 2>&1 || true
		opkg install "$pkg"
	else
		printf 'Warning: no apk/opkg found; please install "%s" manually.\n' "$pkg" >&2
		return 1
	fi
}

# 1. Locate local repo files or fetch from GitHub (for curl | sh one-liner)
SCRIPT_DIR=""
if [ -n "$0" ] && [ -f "$0" ]; then
	SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
fi

if [ -z "$SCRIPT_DIR" ] || [ ! -f "${SCRIPT_DIR}/usr/bin/awg-warpscout-daemon" ]; then
	printf 'Fetching %s/%s (%s) from GitHub...\n' "$REPO_OWNER" "$REPO_NAME" "$REPO_BRANCH"
	TMP_SRC_DIR="/tmp/${REPO_NAME}-install.$$"
	mkdir -p "$TMP_SRC_DIR"
	download_to_stdout "$REPO_TARBALL" | tar -xz -C "$TMP_SRC_DIR"
	SCRIPT_DIR="${TMP_SRC_DIR}/${REPO_NAME}-${REPO_BRANCH}"
	if [ ! -f "${SCRIPT_DIR}/usr/bin/awg-warpscout-daemon" ]; then
		printf 'Error: failed to locate repository files after download.\n' >&2
		exit 1
	fi
fi

# 2. Check and install system dependencies (curl, amneziawg-tools)
if ! command -v curl >/dev/null 2>&1; then
	printf 'Installing missing dependency: curl...\n'
	install_pkg curl
fi

if ! command -v awg >/dev/null 2>&1; then
	printf 'Installing missing dependency: amneziawg-tools...\n'
	install_pkg amneziawg-tools
fi

# 3. Check and install warpscout (https://github.com/vernette/warpscout)
if ! command -v warpscout >/dev/null 2>&1; then
	printf 'warpscout not found. Installing warpscout from vernette/warpscout...\n'
	download_to_stdout "$WARPSCOUT_INSTALL_URL" | sh
	if ! command -v warpscout >/dev/null 2>&1; then
		printf 'Error: warpscout installation failed or binary is not in PATH.\n' >&2
		exit 1
	fi
	printf 'warpscout installed: %s\n' "$(command -v warpscout)"
else
	printf 'warpscout already installed: %s\n' "$(command -v warpscout)"
fi

# 4. Install daemon, init script, and UCI config
printf 'Installing awg-warpscout-daemon...\n'

mkdir -p /usr/bin /etc/init.d /etc/config

cp "${SCRIPT_DIR}/usr/bin/awg-warpscout-daemon" /usr/bin/awg-warpscout-daemon
chmod 0755 /usr/bin/awg-warpscout-daemon

cp "${SCRIPT_DIR}/etc/init.d/awg-warpscout" /etc/init.d/awg-warpscout
chmod 0755 /etc/init.d/awg-warpscout

if [ -f /etc/config/awg-warpscout ]; then
	cp "${SCRIPT_DIR}/etc/config/awg-warpscout" /etc/config/awg-warpscout.new
	chmod 0644 /etc/config/awg-warpscout.new
	printf 'Existing /etc/config/awg-warpscout preserved; new default saved to /etc/config/awg-warpscout.new\n'
else
	cp "${SCRIPT_DIR}/etc/config/awg-warpscout" /etc/config/awg-warpscout
	chmod 0644 /etc/config/awg-warpscout
	printf 'Created default /etc/config/awg-warpscout\n'
fi

# 5. Install LuCI web interface (OpenWrt 25 JS API)
if [ -d "${SCRIPT_DIR}/luci-app-awg-warpscout" ]; then
	printf 'Installing luci-app-awg-warpscout (OpenWrt 25 LuCI JS UI)...\n'
	mkdir -p /www/luci-static/resources/view/awg-warpscout \
		/usr/share/luci/menu.d \
		/usr/share/rpcd/acl.d

	cp "${SCRIPT_DIR}/luci-app-awg-warpscout/htdocs/luci-static/resources/view/awg-warpscout/"*.js \
		/www/luci-static/resources/view/awg-warpscout/
	chmod 0644 /www/luci-static/resources/view/awg-warpscout/*.js

	cp "${SCRIPT_DIR}/luci-app-awg-warpscout/root/usr/share/luci/menu.d/luci-app-awg-warpscout.json" \
		/usr/share/luci/menu.d/luci-app-awg-warpscout.json
	chmod 0644 /usr/share/luci/menu.d/luci-app-awg-warpscout.json

	cp "${SCRIPT_DIR}/luci-app-awg-warpscout/root/usr/share/rpcd/acl.d/luci-app-awg-warpscout.json" \
		/usr/share/rpcd/acl.d/luci-app-awg-warpscout.json
	chmod 0644 /usr/share/rpcd/acl.d/luci-app-awg-warpscout.json

	rm -rf /tmp/luci-indexcache* /tmp/luci-modulecache/
	if [ -x /etc/init.d/rpcd ]; then
		/etc/init.d/rpcd restart
	fi
fi

# 6. Auto-register warpscout account if missing
if [ ! -f /root/warpscout-account.json ]; then
	printf 'Registering WARP account at /root/warpscout-account.json...\n'
	warpscout register -a /root/warpscout-account.json >/dev/null 2>&1 || warpscout register >/dev/null 2>&1 || true
fi

# 7. Enable and start service
/etc/init.d/awg-warpscout enable
/etc/init.d/awg-warpscout stop >/dev/null 2>&1 || true
/etc/init.d/awg-warpscout start

printf '\nInstallation complete!\n'
printf '  CLI status: awg-warpscout-daemon status\n'
printf '  LuCI UI:    Services -> AWG WARP Scout\n'
if [ ! -f /root/warpscout-account.json ]; then
	printf '  Note: /root/warpscout-account.json could not be auto-registered.\n'
	printf '        Run "warpscout register -a /root/warpscout-account.json" manually.\n'
fi

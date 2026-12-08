#!/bin/sh

set -e

if [ "$(id -u)" -ne 0 ]; then
	printf 'Error: uninstall.sh must be run as root.\n' >&2
	exit 1
fi

PURGE_CONFIG=0
REMOVE_WARPSCOUT=0

for arg in "$@"; do
	case "$arg" in
		--purge)
			PURGE_CONFIG=1
			REMOVE_WARPSCOUT=1
			;;
		--with-warpscout)
			REMOVE_WARPSCOUT=1
			;;
	esac
done

printf 'Uninstalling awg-warpscout-daemon and luci-app-awg-warpscout...\n'

if [ -x /etc/init.d/awg-warpscout ]; then
	/etc/init.d/awg-warpscout stop >/dev/null 2>&1 || true
	/etc/init.d/awg-warpscout disable >/dev/null 2>&1 || true
fi

rm -f /usr/bin/awg-warpscout-daemon
rm -f /etc/init.d/awg-warpscout

# Remove LuCI files
rm -rf /www/luci-static/resources/view/awg-warpscout
rm -f /usr/share/luci/menu.d/luci-app-awg-warpscout.json
rm -f /usr/share/rpcd/acl.d/luci-app-awg-warpscout.json

# Remove runtime/temp files
rm -rf /tmp/awg-warpscout.lock
rm -f /tmp/awg-warpscout.log /tmp/awg-warpscout.log.tmp /tmp/awg-warpscout.speed /tmp/warpscout-scan.*.out

if [ "$PURGE_CONFIG" -eq 1 ]; then
	rm -f /etc/config/awg-warpscout /etc/config/awg-warpscout.new
	printf 'Removed /etc/config/awg-warpscout (--purge).\n'
else
	if [ -f /etc/config/awg-warpscout ]; then
		printf 'Preserved /etc/config/awg-warpscout (pass --purge to remove config and warpscout).\n'
	fi
fi

if [ "$REMOVE_WARPSCOUT" -eq 1 ]; then
	ws_bin=$(command -v warpscout 2>/dev/null || true)
	[ -n "$ws_bin" ] && rm -f "$ws_bin"
	rm -f /usr/bin/warpscout /root/warpscout-account.json
	printf 'Removed warpscout binary and /root/warpscout-account.json.\n'
else
	printf 'Note: warpscout, amneziawg-tools, and curl were left installed (pass --purge or --with-warpscout to remove warpscout).\n'
fi

# Refresh LuCI and rpcd
rm -rf /tmp/luci-indexcache* /tmp/luci-modulecache/
if [ -x /etc/init.d/rpcd ]; then
	/etc/init.d/rpcd restart
fi

printf 'Uninstallation complete.\n'

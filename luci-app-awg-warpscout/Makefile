include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-awg-warpscout
PKG_VERSION:=1.0.0
PKG_RELEASE:=1

LUCI_TITLE:=LuCI support for AWG WARP Scout Daemon
LUCI_DEPENDS:=+luci-base +amneziawg-tools +curl
LUCI_PKGARCH:=all

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature

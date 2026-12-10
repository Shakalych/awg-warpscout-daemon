# awg-warpscout-daemon

Автономный `procd`-демон на POSIX shell (`/bin/sh`, BusyBox `ash`) и веб-интерфейс LuCI (**`luci-app-awg-warpscout`**) для OpenWrt 25.x. Связывает **[`vernette/warpscout`](https://github.com/vernette/warpscout)** с активным интерфейсом **AmneziaWG (AWG)** для автоматического поддержания минимального пинга, стабильного просмотра YouTube и защиты от «тихих» DPI-блокировок.

---

## Быстрая установка в одну строку (OpenWrt)

Скрипт `install.sh` **автоматически проверит и доустановит** недостающие зависимости (`curl`, `amneziawg-tools` через `apk`/`opkg` и сам бинарник **`warpscout`** из `vernette/warpscout`), развернёт демон, UCI-конфиг и интерфейс LuCI:

```sh
wget -qO- https://raw.githubusercontent.com/Shakalych/awg-warpscout-daemon/main/install.sh | sh
```
*или через `curl`:*
```sh
curl -fsSL https://raw.githubusercontent.com/Shakalych/awg-warpscout-daemon/main/install.sh | sh
```

### Локальная установка из папки
```sh
cd /tmp/awg-warpscout-daemon
chmod +x install.sh
./install.sh
```

---

## Возможности

- **Полная автономность (`procd` + BusyBox `ash`):** работает на чистом `/bin/sh` без `bash`, Python или Node.js.
- **Многоуровневый Health Check:**
  1. Проверка возраста рукопожатия (`awg show <iface> latest-handshakes`, порог `150` сек).
  2. Проверка HTTP-связности без DNS-зависимости (`http://1.1.1.1` через `--interface awg0`).
  3. Проверка доступности **YouTube** через туннель (`https://www.youtube.com/generate_204` с резолвом IPv4 через `1.1.1.1` + `curl --resolve` поверх `awg0`).
  4. Замер реального RTT туннеля (`ping -I <tunnel_ip> 1.1.1.1`) и скорости скачивания (**`min_speed_mbps`**, по умолчанию `10` Мбит/с для комфортного стриминга на нескольких устройствах).
- **Умный подбор IPv4-эндпоинта через `warpscout`:**
  - Автоматическое переключение при отвале, недоступности YouTube, падении скорости ниже порога или деградации пинга сверх `ping_threshold_ms` (`25` мс).
  - Двойная защита от RU/московских нод (`-exclude-node DME,SVO,VKO -exclude-country RU` + строгий фильтр в `awk` по `exclude_colos`).
  - Поддержка `wan_interface 'none'` (рекомендуется при использовании PBR / Podkop).
- **Совместимость с AmneziaWG 3.1 (`I1`):** после `awg set` и обновления анонимной/именованной секции UCI (`@amneziawg_awg0[0]`) выполняется `ifup <iface>` для повторной отправки init-пакета обфускации `I1`.
- **LuCI веб-интерфейс (`Services → AWG WARP Scout`):**
  - **Status & Control:** статус службы (Start/Stop/Restart), эндпоинт, возраст handshake, бейджи `HTTP Health Check` и `YouTube Check`, текущая скорость (`Download Speed`), пинг, кнопки **Check Now**, **Force Switch Endpoint** и **Speed & YouTube Test**.
  - **Settings:** полная настройка `/etc/config/awg-warpscout` через современный `L.form.Map`.
  - **Logs:** просмотр `/tmp/awg-warpscout.log` (кольцевой буфер 200 строк) с автопрокруткой и очисткой.

---

## Структура проекта

```text
awg-warpscout-daemon/
├── etc/
│   ├── config/awg-warpscout          # Конфигурация UCI
│   └── init.d/awg-warpscout          # procd-сервис с respawn и reload-триггером
├── usr/
│   └── bin/awg-warpscout-daemon      # Основной POSIX sh/ash демон и CLI
├── luci-app-awg-warpscout/           # LuCI JS-приложение для OpenWrt 25.x
│   ├── Makefile
│   ├── htdocs/luci-static/resources/view/awg-warpscout/
│   │   ├── status.js
│   │   ├── settings.js
│   │   └── logs.js
│   └── root/usr/share/
│       ├── luci/menu.d/luci-app-awg-warpscout.json
│       └── rpcd/acl.d/luci-app-awg-warpscout.json
├── install.sh                        # Установщик (включая автоустановку warpscout)
├── uninstall.sh                      # Скрипт полного удаления с роутера
├── LICENSE
└── README.md
```

---

## CLI-команды

```sh
awg-warpscout-daemon status        # Текущий статус туннеля, YouTube, скорости и RTT
awg-warpscout-daemon check         # Ручной прогон одного цикла проверки
awg-warpscout-daemon force-switch  # Принудительный скан warpscout и переключение эндпоинта
awg-warpscout-daemon speedtest     # Проверка YouTube и замер скорости загрузки (Mbps)
```

---

## Удаление (Uninstall)

Удалить демон, `init.d`-сервис и файлы LuCI с сохранением `/etc/config/awg-warpscout` и `warpscout`:
```sh
wget -qO- https://raw.githubusercontent.com/Shakalych/awg-warpscout-daemon/main/uninstall.sh | sh
```
Полное удаление (вместе с конфигом `/etc/config/awg-warpscout`, бинарником `warpscout` и `/root/warpscout-account.json`):
```sh
wget -qO- https://raw.githubusercontent.com/Shakalych/awg-warpscout-daemon/main/uninstall.sh | sh -s -- --purge
```

---

## Параметры UCI (`/etc/config/awg-warpscout`)

| Опция | По умолчанию | Описание |
| :--- | :--- | :--- |
| `enabled` | `1` | Включение/выключение демона (`1`/`0`) |
| `interface` | `awg0` | Интерфейс AmneziaWG |
| `peer_section` | `''` | Секция пира в `/etc/config/network` (пусто = автопоиск по `public_key`) |
| `wan_interface` | `none` | WAN-интерфейс для бинда `warpscout` (`none` отключает привязку) |
| `check_interval` | `300` | Интервал проверки в секундах (`2`, `5`, `10` поддерживаются как минуты) |
| `handshake_timeout` | `150` | Максимальный возраст handshake в секундах |
| `ping_threshold_ms` | `25` | Порог улучшения пинга (мс) для переключения живого туннеля |
| `health_url` | `http://1.1.1.1` | URL для базовой HTTP-проверки через туннель |
| `ping_target` | `1.1.1.1` | IP-адрес для замера RTT внутри туннеля |
| `youtube_health_check` | `1` | Автоматически переключать эндпоинт при недоступности YouTube |
| `youtube_url` | `https://www.youtube.com/generate_204` | URL проверки доступности YouTube |
| `min_speed_mbps` | `10` | Минимальная скорость скачивания в Мбит/с (`0` — отключить) |
| `speedtest_url` | `https://speed.cloudflare.com/__down?bytes=2000000` | URL для замера скорости загрузки |
| `exclude_colos` | `DME SVO VKO MOW RU MOSCOW` | Исключаемые локации (фильтр в `awk`) |
| `warpscout_args` | `-P -plain -a /root/warpscout-account.json -exclude-node DME,SVO,VKO -exclude-country RU` | Аргументы `warpscout scan` |

---

## Благодарности

- **[vernette](https://github.com/vernette)** — автор [`vernette/warpscout`](https://github.com/vernette/warpscout), на базе которого работает сканирование и подбор эндпоинтов Cloudflare WARP.
- **[Slava-Shchipunov](https://github.com/Slava-Shchipunov)** — автор [`Slava-Shchipunov/awg-openwrt`](https://github.com/Slava-Shchipunov/awg-openwrt), по установщику которого ставился AmneziaWG на OpenWrt (`amneziawg-install.sh`).
- Дисклеймер: проект представляет собой **жуткое вайбхрючево** 😄 — написан и отлажен в паре с ИИ, зато проверен в бою на реальном роутере с OpenWrt 25.12.6.

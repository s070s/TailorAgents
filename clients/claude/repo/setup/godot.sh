
# Headless Godot in the version GODOT_VERSION (tailor-agents.json "setup") as `godot`, also named by $GODOT and $G.
setup_godot() {
  local version="${GODOT_VERSION:?}" target=/usr/local/bin/godot archive=/tmp/godot.zip file address
  file="Godot_v${version}-stable_linux.x86_64"
  if ! { [ -x "$target" ] && "$target" --version 2>/dev/null | grep -qF "$version."; }; then
    for address in "https://github.com/godotengine/godot/releases/download/${version}-stable/${file}.zip" \
      "https://downloads.godotengine.org/?version=${version}&flavor=stable&slug=linux.x86_64.zip&platform=linux.64"; do
      curl -fsSL --max-time 100 "$address" -o "$archive" && unzip -oq "$archive" -d /tmp/godot && break
    done
    install -m 755 "/tmp/godot/$file" "$target" 2>/dev/null
  fi
  if ! "$target" --version >/dev/null 2>&1; then
    fail "Godot $version not installed: add downloads.godotengine.org to the allowed domains of this cloud environment."
    return
  fi
  persist "GODOT=$target"
  persist "G=$target"
}
setup_godot

#!/usr/bin/env bash
# Puts the installers of a release where the links of www.wisemapping.com download them, and makes
# those links point to them:
#
#   1. takes the installers of the GitHub release (or of a folder), and checks their sums,
#   2. uploads them to the folder of the version, in the Space "wisemapping-desktop" of DigitalOcean,
#   3. checks that everybody can download each one,
#   4. writes the new files in app/desktop-release.json of wise-homepage, which its links read.
#
# The files of the versions before stay. The page changes once wise-homepage is committed and deployed.
set -euo pipefail

usage() {
    cat <<'USAGE'
Usage: scripts/publish-downloads.sh [options] [version]

  version         The release, such as 0.6.0. The version of package.json by default.
  --from DIR      Take the installers from a folder, instead of from the GitHub release.
  --dry-run       Say what would be done, without uploading nor changing anything.
  --force         Upload again a file that is already there with another content.
  --no-homepage   Only upload.

Settings:
  SPACES_KEY, SPACES_SECRET   The key of the Space. By default, those of ~/.s3cfg.
  HOMEPAGE                    The checkout of wise-homepage. By default ../../wise-homepage.
USAGE
}

root="$(cd "$(dirname "$0")/.." && pwd)"
endpoint="${SPACES_ENDPOINT:-https://wisemapping-desktop.sfo3.digitaloceanspaces.com}"
cdn="${SPACES_CDN:-https://wisemapping-desktop.sfo3.cdn.digitaloceanspaces.com}"
region="${SPACES_REGION:-sfo3}"
homepage="${HOMEPAGE:-$root/../../wise-homepage}"
version="" from="" dry_run="" force="" with_homepage=1

fail() {
    echo "Error: $1" >&2
    exit 1
}

while [ $# -gt 0 ]; do
    case "$1" in
        --from) from="${2:?--from needs a folder}"; shift ;;
        --dry-run) dry_run=1 ;;
        --force) force=1 ;;
        --no-homepage) with_homepage="" ;;
        -h | --help) usage; exit 0 ;;
        -*) usage >&2; exit 2 ;;
        *) version="${1#v}" ;;
    esac
    shift
done
if [ -z "$version" ]; then version="$("$root/scripts/check-version.sh")"; fi
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-[0-9]+)?$ ]] || fail "\"$version\" is not a version"

release_file="$homepage/app/desktop-release.json"
if [ -n "$with_homepage" ] && [ ! -f "$release_file" ]; then
    fail "$release_file does not exist: set HOMEPAGE, or use --no-homepage"
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# 1. The installers.
if [ -z "$from" ]; then
    from="$work/installers"
    echo "Downloading the release v$version"
    gh release download "v$version" --repo wisemapping/wisemapping-mobile --dir "$from"
    [ -f "$from/SHA256SUMS.txt" ] || fail "The release has no SHA256SUMS.txt"
fi
if [ -f "$from/SHA256SUMS.txt" ]; then
    (cd "$from" && shasum -a 256 --check --quiet SHA256SUMS.txt) || fail "The installers are not those of SHA256SUMS.txt"
fi

# What the page links to. The names are those that Tauri gives.
mac="WiseMapping_${version}_universal.dmg"
windows="WiseMapping_${version}_x64-setup.exe"
linux="WiseMapping_${version}_amd64.deb"
if [ -n "$with_homepage" ]; then
    for name in "$mac" "$windows" "$linux"; do
        [ -f "$from/$name" ] || fail "$name is missing in $from"
    done
fi

files=()
for file in "$from"/*; do
    case "$file" in
        *.dmg | *.exe | *.msi | *.deb | *.rpm | *.AppImage)
            # A folder may have those of other versions.
            [[ "$(basename "$file")" == *[_-]"$version"[_-]* ]] || fail "$(basename "$file") is not of the version $version"
            files+=("$file")
            ;;
        */SHA256SUMS.txt) files+=("$file") ;;
    esac
done
[ ${#files[@]} -gt 0 ] || fail "There are no installers in $from"

# 2. The upload.
setting() { sed -nE "s/^$1 *= *(.+)$/\1/p" "$HOME/.s3cfg" 2> /dev/null | head -1; }
if [ -z "$dry_run" ]; then
    key="${SPACES_KEY:-$(setting access_key)}"
    secret="${SPACES_SECRET:-$(setting secret_key)}"
    if [ -z "$key" ] || [ -z "$secret" ]; then fail "Set SPACES_KEY and SPACES_SECRET, or have them in ~/.s3cfg"; fi
fi

type_of() {
    case "$1" in
        *.dmg) echo application/x-apple-diskimage ;;
        *.exe) echo application/vnd.microsoft.portable-executable ;;
        *.msi) echo application/x-msi ;;
        *.deb) echo application/vnd.debian.binary-package ;;
        *.rpm) echo application/x-rpm ;;
        *.txt) echo text/plain ;;
        *) echo application/octet-stream ;;
    esac
}
size_of() { wc -c < "$1" | tr -d ' '; }
md5_of() { openssl md5 -r "$1" | cut -d' ' -f1; }
# The status, the size and the sum of what is published at an address.
published() {
    curl --silent --show-error --head --retry 3 "$1" | tr -d '\r' | awk '
        /^HTTP/ { status = $2 }
        tolower($1) == "content-length:" { size = $2 }
        tolower($1) == "etag:" { gsub(/"/, "", $2); etag = $2 }
        END { print status, size, etag }'
}

for file in "${files[@]}"; do
    name="$(basename "$file")"
    # From the Space and not from its CDN, which may remember what was there.
    read -r status _ etag <<< "$(published "$endpoint/$version/$name")"
    # A Space answers 403 or 404 for what is not there.
    case "$status" in 200 | 403 | 404) ;; *) fail "$endpoint does not answer as expected (${status:-no answer})" ;; esac
    if [ "$status" = 200 ] && [ "$etag" = "$(md5_of "$file")" ]; then
        echo "Already there: $version/$name"
        continue
    fi
    if [ "$status" = 200 ] && [ -z "$force" ]; then
        fail "$version/$name is already there with another content. Publish another version, or use --force."
    fi
    if [ -n "$dry_run" ]; then
        echo "Would upload: $version/$name ($(size_of "$file") bytes)"
        continue
    fi
    echo "Uploading $version/$name"
    # The key goes through the input: the arguments of a command can be seen by others.
    printf 'user = "%s:%s"\n' "$key" "$secret" | curl --config - --fail-with-body --silent --show-error \
        --aws-sigv4 "aws:amz:$region:s3" --upload-file "$file" \
        --header "x-amz-acl: public-read" --header "Content-Type: $(type_of "$name")" \
        "$endpoint/$version/$name" || { echo >&2; fail "$name was not uploaded. Run it again to go on from here."; }
done

# 3. What everybody gets.
if [ -z "$dry_run" ]; then
    for file in "${files[@]}"; do
        name="$(basename "$file")"
        read -r status size _ <<< "$(published "$cdn/$version/$name")"
        [ "$status" = 200 ] || fail "$cdn/$version/$name answers $status"
        if [ "$size" != "$(size_of "$file")" ]; then
            fail "$cdn/$version/$name has $size bytes and not $(size_of "$file"). After --force, the CDN takes up to an hour."
        fi
    done
    echo "All of them can be downloaded from $cdn/$version/"
fi

# 4. The links of the page.
if [ -n "$with_homepage" ]; then
    if [ -n "$dry_run" ]; then
        echo "Would link $mac, $windows and $linux in $release_file"
        exit 0
    fi
    cat > "$release_file" <<JSON
{
  "version": "$version",
  "url": "$cdn/$version",
  "mac": "$mac",
  "windows": "$windows",
  "linux": "$linux"
}
JSON
    echo "The links of wise-homepage are those of $version. Review, commit and deploy it to publish them."
fi

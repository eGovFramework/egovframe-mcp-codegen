#!/usr/bin/env bash
set -euo pipefail

# Run from the repository root after npm ci.
case "$*" in
  '5.1 boot') major=61 ;;
  '4.3 boot'|'4.3 war') major=52 ;;
  *) echo 'Usage: bash scripts/verify-generated.sh <5.1 boot | 4.3 boot | 4.3 war>' >&2; exit 2 ;;
esac

work=$(mktemp -d)
cleanup() {
  if [[ -n ${pid:-} ]]; then
    kill "$pid" 2>/dev/null || true
    wait "$pid" || true
  fi
  rm -rf "$work"
}
trap cleanup EXIT

node scripts/generate-board.mjs "$1" "$2" "$work"
mkdir -p "$work/board-app/src/test/java"
cp tests/generated/BoardSchemaTest.java "$work/board-app/src/test/java/"
cd "$work/board-app"
mvn -B -ntp -V -DfailIfNoTests=true verify
for entity in Board Article; do
  javap -verbose target/classes/egovframework/example/*/service/"${entity}VO.class" | grep -F "major version: $major"
done

url=http://127.0.0.1:8080
if [[ $2 == boot ]]; then
  java -jar target/board-app-1.0.0.jar --server.address=127.0.0.1 --server.port=8080 &
else
  # Tomcat 9 supports both javax.servlet and Java 8.
  version=9.0.125
  curl -fsS "https://repo.maven.apache.org/maven2/org/apache/tomcat/tomcat/$version/tomcat-$version.tar.gz" -o tomcat.tar.gz
  echo '8ade0e83353f9b96ba3780c03c74f3f077b09602e3c3a2071f8e64214a55434a4374e6457443a9a84d8d8427fa184cd956383c7003aae0562839d7994e785f31  tomcat.tar.gz' | shasum -a 512 -c -
  tar -xzf tomcat.tar.gz --exclude '*/webapps/*'
  tomcat=$PWD/apache-tomcat-$version
  mkdir -p "$tomcat/webapps"
  cp target/board-app-1.0.0.war "$tomcat/webapps/board.war"
  url+=/board
  bash "$tomcat/bin/catalina.sh" run &
fi
pid=$!

check_list() {
  local status
  status=$(curl -s --retry-connrefused --retry 60 --retry-delay 1 --max-time 15 \
    -H 'Accept-Language: ko' -o "$1.html" -w '%{http_code}' "$url/egov${1}List.do")
  echo "$1: HTTP $status"
  [[ $status == 200 ]]
  if ! grep -F "$2" "$1.html"; then
    echo "Missing Korean column label: $2" >&2
    grep -F '<th ' "$1.html" >&2
    exit 1
  fi
}
check_list Board 게시판명
check_list Article 게시글명

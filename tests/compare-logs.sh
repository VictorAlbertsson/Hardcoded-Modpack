#!/bin/bash
# Compares the WARN/ERROR lines of two test-server runs (latest.log and KubeJS logs), ignoring timestamps, thread
# names, numbers and the test suite's own output. Prints the lines only in the first run, then only in the second.
# Usage: compare-logs.sh <logs-dir-a> <logs-dir-b>   (e.g. tests/work/logs-pack tests/work/logs-control)
norm() {
  cat "$1/latest.log" "$1"/kubejs/*.log 2>/dev/null |
    grep -E '(/|\] \[|\[)(WARN|ERROR)\]|\] \[(WARN|ERROR)\] ' |
    grep -vE 'SELFTEST|PROBE|zz_[a-z_]+\.js|server_scripts:zz_' |
    sed -E 's/^\[[^]]*\] \[[^]]*\/(WARN|ERROR)\] /[\1] /; s/^\[[0-9:]+\] \[(WARN|ERROR)\] /[\1] /; s/[0-9]+/#/g; s/@[0-9a-f#]+/@#/g' |
    cut -c1-260 | sort -u
}
A=$(mktemp); B=$(mktemp); trap 'rm -f "$A" "$B"' EXIT
norm "$1" > "$A"; norm "$2" > "$B"
echo "== $(wc -l < "$A") distinct lines in $1, $(wc -l < "$B") in $2"
echo "== only in $1:"; comm -23 "$A" "$B"
echo "== only in $2:"; comm -13 "$A" "$B"

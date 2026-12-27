#!/bin/sh
# runs game batches in parallel: par.sh <games each> [qlen]
for s in 11 12 13 14; do timeout 110 node test/games.mjs $1 $s ${2:-180} </dev/null > /tmp/g$s 2>&1 & done; wait
cat /tmp/g11 /tmp/g12 /tmp/g13 /tmp/g14 | tr '|' '\n' | sed 's/^ *//' | awk '/bad|STUCK|INVAR|MISM|TIE/{print;next} NF>=2{v=$NF;$NF="";a[$0]+=v} END{for(k in a)printf "%s%.2f\n",k,a[k]/4}' | sort | paste -sd'|' | fold -w 220
awk 'BEGIN{}' ; cat /tmp/g1[1-4] | tr '|' '\n' | sed 's/^ *//' | awk '{a[$1]+=$2} END{printf "\nYPC %.2f  CMP%% %.1f  YPA %.2f  INT%% %.2f  SACK%% %.2f  3D%% %.1f FG%% %.1f\n",a["p.ry"]/a["p.ra"],100*a["p.pc"]/a["p.pa"],a["p.pyd"]/a["p.pa"],100*a["p.pi"]/a["p.pa"],100*a["p.sk"]/(a["p.pa"]+a["p.sk"]),100*a["d3c"]/a["d3"],100*a["p.fgm"]/a["p.fga"]}'

#!/bin/sh
# Every picture of the Motorhome's rooms, about 25 minutes on two cores. Run it in a working folder outside this repository that holds
# Microsoft-Rocketbox (cloned from github.com/microsoft/Microsoft-Rocketbox) and afo.png (the league's logo, white on nothing).
set -e
here=$(cd "$(dirname "$0")" && pwd); out=$here/../../../src/assets/motorhome; mkdir -p final "$out"
a=Microsoft-Rocketbox/Assets/Avatars; for p in "$a"/Professions/Business_*; do [ -e "$a/Adults/$(basename "$p")" ] || ln -s "../Professions/$(basename "$p")" "$a/Adults/"; done          # the reporters in office clothes
python3 "$here/outside.py" x 32 1 final/outside          # first: it is the view through the motorhome's door
for v in tall wide; do python3 "$here/room.py" $v 32 1 final/room-$v; done
python3 "$here/press.py" x 48 1 final/press
python3 "$here/plates.py" final/outside "$out" outside 88
for v in tall wide; do python3 "$here/plates.py" final/room-$v "$out" room-$v 90; done
python3 "$here/plates.py" final/press "$out" press 84
python3 "$here/plates.py" at final "$out"

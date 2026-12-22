# Central logging checks. The checks before this one created the events.
m=/var/log/multisite
sleep 2
log L1 ls -l $m
r=0
for n in HQ-R1 HQ-CORE1 HQ-FW1 HQ-FW2 BR1-R1 BR2-R1 HQ-MON1; do [ -s "$m/$n.log" ] || r=1; done
verdict L1 $r
log L2 grep -m 5 'users-drop' $m/HQ-CORE1.log; a=$?
log L2 grep -m 5 'users-drop' $m/BR1-R1.log; b=$?
log L2 grep -m 5 'users-drop' $m/BR2-R1.log; verdict L2 $((a+b+$?))
log L3 grep -iE 'master state|backup state' $m/HQ-FW1.log; a=$?
log L3 grep -iE 'master state' $m/HQ-FW2.log; verdict L3 $((a+$?))
log L4 grep -m 5 'established' $m/BR1-R1.log; a=$?
log L4 grep -m 5 'established' $m/BR2-R1.log; verdict L4 $((a+$?))

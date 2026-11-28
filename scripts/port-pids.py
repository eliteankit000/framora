import os, sys, glob, struct
ports = {int(p) for p in sys.argv[1:]}
inodes = set()
for f in ('/proc/net/tcp', '/proc/net/tcp6'):
    try:
        lines = open(f).read().splitlines()[1:]
    except OSError:
        continue
    for ln in lines:
        p = ln.split()
        if len(p) < 10: continue
        local, state, inode = p[1], p[3], p[9]
        if state != '0A':  # LISTEN
            continue
        port = int(local.split(':')[1], 16)
        if port in ports:
            inodes.add(inode)
if not inodes: sys.exit(1)
found = set()
for fd in glob.glob('/proc/[0-9]*/fd/*'):
    try:
        tgt = os.readlink(fd)
    except OSError:
        continue
    if tgt.startswith('socket:[') and tgt[8:-1] in inodes:
        found.add(int(fd.split('/')[2]))
for pid in sorted(found):
    print(pid)
sys.exit(0 if found else 1)

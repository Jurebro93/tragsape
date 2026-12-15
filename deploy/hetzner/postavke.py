#!/usr/bin/env python3
"""Jednokratni obrazac za tajne (Stripe, Resend, tajni ključ Supabasea).

Radi na 127.0.0.1:8099 iza Caddyja, samo na privremenoj adresi i samo pod nasumičnom
putanjom iz /etc/tragsape/postavke-token. Vrijednosti idu iz vlasnikova preglednika
izravno u /etc/tragsape/env; nigdje se ne ispisuju. /<token>/stanje pokazuje kraj
dnevnika postavljanja i izgradnje (bez tajni), da se postavljanje može pratiti izvana.
"""
import html, os, re, subprocess, urllib.parse
from http.server import BaseHTTPRequestHandler, HTTPServer

TOKEN = open("/etc/tragsape/postavke-token").read().strip()
ENV = "/etc/tragsape/env"
FIELDS = {
    "STRIPE_SECRET_KEY": re.compile(r"^(sk|rk)_(live|test)_[A-Za-z0-9]+$"),
    "STRIPE_WEBHOOK_SECRET": re.compile(r"^whsec_[A-Za-z0-9]+$"),
    "RESEND_API_KEY": re.compile(r"^re_[A-Za-z0-9_]+$"),
    # Novi tajni ključ Supabasea (sb_secret_); stari JWT prolazi samo da se promjena može vratiti.
    "SUPABASE_SECRET_KEY": re.compile(r"^(sb_secret_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$"),
}
PAGE = """<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>Trag šape – postavke</title><body style="font-family:sans-serif;max-width:32rem;margin:2rem auto;padding:0 1rem">
{body}</body>"""
FORM = """<h1>Tajne aplikacije</h1><p>Zalijepi samo vrijednosti koje mijenjaš; prazna polja ostaju kakva jesu. Polja su skrivena i nigdje se ne prikazuju.</p>
<form method=post>{fields}<p><button style="font-size:1.1rem;padding:.6rem 1.2rem">Spremi</button></p></form>{note}"""


def present():
    text = open(ENV).read()
    return {k for k in FIELDS if re.search(rf"^{k}=.+", text, re.M)}


def save(values):
    lines = [l for l in open(ENV).read().splitlines() if l.split("=", 1)[0] not in values]
    lines += [f"{k}={v}" for k, v in values.items()]
    with open(ENV, "w") as f:
        f.write("\n".join(lines) + "\n")


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, code, body, ctype="text/html; charset=utf-8"):
        data = body.encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def form(self, note=""):
        done = present()
        fields = "".join(
            f'<p><label>{k}{" (već upisan)" if k in done else ""}<br>'
            f'<input type=password name={k} autocomplete=off style="width:100%;font-size:1rem"></label></p>'
            for k in FIELDS)
        return PAGE.format(body=FORM.format(fields=fields, note=note))

    def do_GET(self):
        path = self.path.split("?")[0].rstrip("/")
        if path == f"/{TOKEN}":
            return self.reply(200, self.form())
        if path == f"/{TOKEN}/stanje":
            out = subprocess.run(
                "tail -n 40 /var/log/tragsape-install.log; echo ---; "
                "journalctl -u tragsape-deploy -u tragsape -n 60 --no-pager -o cat; echo ---; "
                "systemctl list-timers 'tragsape-*' --no-pager; echo ---; "
                "journalctl -u tragsape-cron -n 20 --no-pager -o cat",
                shell=True, capture_output=True, text=True).stdout
            return self.reply(200, out, "text/plain; charset=utf-8")
        self.reply(404, "")

    def do_POST(self):
        if self.path.split("?")[0].rstrip("/") != f"/{TOKEN}":
            return self.reply(404, "")
        length = min(int(self.headers.get("Content-Length", 0)), 10000)
        data = urllib.parse.parse_qs(self.rfile.read(length).decode())
        values, bad = {}, []
        for key, pattern in FIELDS.items():
            value = (data.get(key) or [""])[0].strip()
            if not value:
                continue
            (values.__setitem__(key, value) if pattern.match(value) else bad.append(key))
        if bad:
            return self.reply(400, self.form(f"<p style=color:#b00>Ne izgleda ispravno: {html.escape(', '.join(bad))}. Ništa nije spremljeno.</p>"))
        if values:
            save(values)
        self.reply(200, self.form(f"<p style=color:#070>Spremljeno: {html.escape(', '.join(values) or 'ništa')}. Aplikacija je ponovno pokrenuta.</p>"))
        if values:
            # Ponovno pokretanje tek nakon odgovora: zahtjev može stići i iz same aplikacije (admin → Stanje sustava),
            # koja bi inače bila ugašena prije nego što primi odgovor.
            subprocess.Popen(["sh", "-c", "sleep 2; systemctl restart tragsape"])


HTTPServer(("127.0.0.1", 8099), Handler).serve_forever()

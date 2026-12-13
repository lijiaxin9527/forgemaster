import re, pathlib
root = pathlib.Path('.')
html = (root/'index.html').read_text(encoding='utf-8')
css = (root/'css/style.css').read_text(encoding='utf-8')
html = html.replace('<link rel="stylesheet" href="css/style.css">', '<style>\n'+css+'\n</style>')
def inline(m):
    src = m.group(1)
    js = (root/src).read_text(encoding='utf-8')
    js = js.replace('</script>', '<\\/script>')
    return '<script>\n'+js+'\n</script>'
html = re.sub(r'<script src="([^"]+)"></script>', inline, html)
out = root/'dist'/'forgemaster.html'
out.parent.mkdir(exist_ok=True)
out.write_text(html, encoding='utf-8')
print('wrote', out, round(out.stat().st_size/1024), 'KB')

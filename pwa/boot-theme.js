// Apply the last visible theme before loading the app CSS.
try {
 const saved=localStorage.getItem('kano-last-theme');
 const theme=saved==='light'||saved==='dark'?saved:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
 document.documentElement.dataset.theme=theme;
 document.documentElement.style.colorScheme=theme;
 document.documentElement.style.backgroundColor=theme==='dark'?'#141414':'#f5f0e7';
} catch {}

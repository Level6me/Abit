#!/usr/bin/env node

/**
 * @file build.js
 * @description Zero-dependency build & bundle pipeline for Apple Torrent Dashboard (Torrent Omni)
 */

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const SRC_DIR = path.join(ROOT_DIR, 'src');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

const CSS_ORDER = [
    'variables.css',
    'base.css',
    'layout.css',
    'components.css',
    'torrents.css',
    'dock.css',
    'modal.css'
];

const JS_ORDER = [
    'vendor_jquery.min.js',
    'vendor_chart.umd.min.js',
    'i18n.js',
    'constants.js',
    'state.js',
    'utils.js',
    'api.js',
    'chart.js',
    'torrents.js',
    'search.js',
    'rss.js',
    'system.js',
    'ui.js',
    'app.js'
];

function formatKB(bytes) {
    return (bytes / 1024).toFixed(1) + ' KB';
}

function build() {
    const startTime = Date.now();
    console.log('🍏 Starting build process for Apple Torrent Dashboard (Torrent Omni)...\n');

    // 0. Generate Dynamic Build Version Timestamp
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const versionStr = `v${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
    const buildTimeStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    console.log(`🏷️ Build Version: ${versionStr} (${buildTimeStr})\n`);

    function injectConstantsMeta(content) {
        if (content.includes('const APP_VERSION')) {
            return content
                .replace(/const APP_VERSION = ['"][^'"]*['"];/, `const APP_VERSION = '${versionStr}';`)
                .replace(/const APP_BUILD_TIME = ['"][^'"]*['"];/, `const APP_BUILD_TIME = '${buildTimeStr}';`);
        }
        return `// Application Metadata (Automatically updated during build)\nconst APP_VERSION = '${versionStr}';\nconst APP_BUILD_TIME = '${buildTimeStr}';\nconst APP_REPO_URL = 'https://github.com/Level6me/Abit';\n\n` + content;
    }

    // Ensure output directories exist
    [DIST_DIR, path.join(DIST_DIR, 'css'), path.join(DIST_DIR, 'js'), PUBLIC_DIR].forEach(dir => {
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    });

    // Render sw.js with cache busting version into output targets only (keep src/ clean)
    const srcSwPath = path.join(SRC_DIR, 'sw.js');
    if (fs.existsSync(srcSwPath)) {
        let swContent = fs.readFileSync(srcSwPath, 'utf8');
        swContent = swContent.replace(/const CACHE_NAME = ['"][^'"]*['"];/, `const CACHE_NAME = 'abit-pwa-${versionStr}';`);
        fs.writeFileSync(path.join(ROOT_DIR, 'sw.js'), swContent);
        fs.writeFileSync(path.join(DIST_DIR, 'sw.js'), swContent);
        fs.writeFileSync(path.join(PUBLIC_DIR, 'sw.js'), swContent);
    }

    // 1. Bundle CSS Modules
    console.log('📦 [1/4] Bundling modular CSS files...');
    let combinedCss = '/* Apple Torrent Dashboard (Torrent Omni) — Bundled Stylesheet */\n\n';
    for (const file of CSS_ORDER) {
        const filePath = path.join(SRC_DIR, 'css', file);
        if (fs.existsSync(filePath)) {
            const content = fs.readFileSync(filePath, 'utf8').trim();
            combinedCss += `/* --- [Module: ${file}] --- */\n${content}\n\n`;
        } else {
            console.warn(`⚠️ Warning: Missing CSS module: ${file}`);
        }
    }
    const distCssPath = path.join(DIST_DIR, 'css', 'style.css');
    fs.writeFileSync(distCssPath, combinedCss.trim() + '\n');
    console.log(`   └─ dist/css/style.css (${formatKB(Buffer.byteLength(combinedCss))})`);

    // 2. Bundle JS Modules
    console.log('📦 [2/4] Bundling modular JS files...');
    let combinedJs = '/**\n * Apple Torrent Dashboard (Torrent Omni) — Bundled Application Logic\n */\n\n';
    for (const file of JS_ORDER) {
        const filePath = path.join(SRC_DIR, 'js', file);
        if (fs.existsSync(filePath)) {
            let content = fs.readFileSync(filePath, 'utf8').trim();
            if (file === 'constants.js') {
                content = injectConstantsMeta(content);
            }
            combinedJs += `// --- [Module: ${file}] ---\n${content}\n\n`;
        } else {
            console.warn(`⚠️ Warning: Missing JS module: ${file}`);
        }
    }
    const distJsPath = path.join(DIST_DIR, 'js', 'app.bundle.js');
    fs.writeFileSync(distJsPath, combinedJs.trim() + '\n');
    console.log(`   └─ dist/js/app.bundle.js (${formatKB(Buffer.byteLength(combinedJs))})`);

    // 3. Generate Standalone Single-File dist/index.html from src/index.html
    console.log('🔨 [3/4] Generating standalone single-file distribution (dist/index.html)...');
    const srcIndexPath = path.join(SRC_DIR, 'index.html');
    if (!fs.existsSync(srcIndexPath)) {
        console.error('❌ Error: src/index.html template not found!');
        process.exit(1);
    }

    let srcHtml = fs.readFileSync(srcIndexPath, 'utf8');
    srcHtml = srcHtml.replace(/__APP_VERSION__/g, versionStr);

    // Replace modular CSS link tag with inlined CSS
    const inlineCss = `<style>\n${combinedCss.trim()}\n</style>`;
    srcHtml = srcHtml.replace(/<link\s+rel="stylesheet"\s+href="[^"]*css\/style\.css"[^>]*>/i, inlineCss);

    // Replace all modular script tags with single inlined script
    const modularScriptTagsRegex = /(?:[ \t]*<script\s+src="js\/[a-zA-Z0-9_\.-]+\.js"><\/script>\s*\n?)+/gi;
    const inlineJs = `<script>\n${combinedJs.trim()}\n</script>`;
    
    // Use a function replacer: a string replacer would interpret "$&"/"$1" inside the
    // bundled vendor code (jQuery/Chart.js) as replacement patterns and corrupt the bundle.
    let standaloneHtml = srcHtml.replace(modularScriptTagsRegex, () => inlineJs + '\n');
    if (!standaloneHtml.includes('<script>\n/**\n * Apple Torrent Dashboard')) {
        // Fallback injection before </body>
        standaloneHtml = standaloneHtml.replace('</body>', `${inlineJs}\n</body>`);
    }

    const distIndexPath = path.join(DIST_DIR, 'index.html');
    fs.writeFileSync(distIndexPath, standaloneHtml);
    console.log(`   └─ dist/index.html (${formatKB(Buffer.byteLength(standaloneHtml))})`);

    // 4. Generate & Synchronize Modular Multi-File Distribution into public/
    console.log('📂 [4/4] Generating modular multi-file distribution in public/...');
    const publicCssDir = path.join(PUBLIC_DIR, 'css');
    const publicJsDir = path.join(PUBLIC_DIR, 'js');
    const publicAssetsDir = path.join(PUBLIC_DIR, 'assets');
    const distAssetsDir = path.join(DIST_DIR, 'assets');
    const srcAssetsDir = path.join(SRC_DIR, 'assets');

    [publicCssDir, publicJsDir, publicAssetsDir, distAssetsDir].forEach(dir => {
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    });

    // Copy assets from src/assets to public/assets and dist/assets
    if (fs.existsSync(srcAssetsDir)) {
        fs.readdirSync(srcAssetsDir).forEach(file => {
            fs.copyFileSync(path.join(srcAssetsDir, file), path.join(publicAssetsDir, file));
            fs.copyFileSync(path.join(srcAssetsDir, file), path.join(distAssetsDir, file));
        });
    }

    // Sync public/ and dist/ web-root favicons and app icons from src/assets/ (keep repository root clean)
    const directAssetIcons = [
        'favicon.ico', 'favicon-16x16.png', 'favicon-32x32.png',
        'icon-192.png', 'icon-512.png', 'icon.png', 'icon.svg', 'icon-symbol.svg'
    ];
    directAssetIcons.forEach(file => {
        const srcFile = path.join(srcAssetsDir, file);
        if (fs.existsSync(srcFile)) {
            fs.copyFileSync(srcFile, path.join(PUBLIC_DIR, file));
            fs.copyFileSync(srcFile, path.join(DIST_DIR, file));
        }
    });

    const appleTouchIconSrc = path.join(srcAssetsDir, 'apple-touch-icon.png');
    const appleTouchTargets = [
        'apple-touch-icon.png', 'apple-touch-icon-precomposed.png',
        'apple-touch-icon-180x180.png', 'apple-touch-icon-180x180-precomposed.png',
        'apple-touch-icon-152x152.png', 'apple-touch-icon-152x152-precomposed.png',
        'apple-touch-icon-120x120.png', 'apple-touch-icon-120x120-precomposed.png',
        'apple-touch-icon-114x114.png', 'apple-touch-icon-114x114-precomposed.png',
        'apple-touch-icon-76x76.png', 'apple-touch-icon-76x76-precomposed.png',
        'apple-touch-icon-57x57.png', 'apple-touch-icon-57x57-precomposed.png'
    ];
    if (fs.existsSync(appleTouchIconSrc)) {
        appleTouchTargets.forEach(file => {
            fs.copyFileSync(appleTouchIconSrc, path.join(PUBLIC_DIR, file));
            fs.copyFileSync(appleTouchIconSrc, path.join(DIST_DIR, file));
        });
    }

    // Copy manifest.json & sw.js if present
    const srcManifest = path.join(SRC_DIR, 'manifest.json');
    if (fs.existsSync(srcManifest)) {
        fs.copyFileSync(srcManifest, path.join(PUBLIC_DIR, 'manifest.json'));
        fs.copyFileSync(srcManifest, path.join(DIST_DIR, 'manifest.json'));
        fs.copyFileSync(srcManifest, path.join(ROOT_DIR, 'manifest.json'));
    }

    const srcSw = path.join(SRC_DIR, 'sw.js');
    if (fs.existsSync(srcSw)) {
        let swContent = fs.readFileSync(srcSw, 'utf8');
        swContent = swContent.replace(/const CACHE_NAME = ['"][^'"]*['"];/, `const CACHE_NAME = 'abit-pwa-${versionStr}';`);
        fs.writeFileSync(path.join(PUBLIC_DIR, 'sw.js'), swContent);
        fs.writeFileSync(path.join(DIST_DIR, 'sw.js'), swContent);
        fs.writeFileSync(path.join(ROOT_DIR, 'sw.js'), swContent);
    }

    // Copy all individual CSS modules to public/css/
    let publicCssCount = 0;
    const srcCssDir = path.join(SRC_DIR, 'css');
    fs.readdirSync(srcCssDir).forEach(file => {
        if (file.endsWith('.css')) {
            fs.copyFileSync(path.join(srcCssDir, file), path.join(publicCssDir, file));
            publicCssCount++;
        }
    });

    // Copy all individual JS modules to public/js/
    let publicJsCount = 0;
    const srcJsDir = path.join(SRC_DIR, 'js');
    fs.readdirSync(srcJsDir).forEach(file => {
        if (file.endsWith('.js')) {
            if (file === 'constants.js') {
                const raw = fs.readFileSync(path.join(srcJsDir, file), 'utf8');
                fs.writeFileSync(path.join(publicJsDir, file), injectConstantsMeta(raw));
            } else {
                fs.copyFileSync(path.join(srcJsDir, file), path.join(publicJsDir, file));
            }
            publicJsCount++;
        }
    });

    // Generate public/index.html with granular modular CSS link tags and cache-busting timestamp
    const versionStamp = Date.now();
    const modularCssLinks = CSS_ORDER
        .map(file => `    <link rel="stylesheet" href="css/${file}?v=${versionStamp}">`)
        .join('\n');

    let publicHtml = fs.readFileSync(srcIndexPath, 'utf8');
    publicHtml = publicHtml.replace(/__APP_VERSION__/g, versionStr);
    publicHtml = publicHtml.replace(
        /<link\s+rel="stylesheet"\s+href="[^"]*css\/style\.css"[^>]*>/i,
        `<!-- Modular Granular Stylesheets -->\n${modularCssLinks}`
    );
    publicHtml = publicHtml.replace(
        /<script\s+src="js\/([a-zA-Z0-9_\.-]+\.js)"><\/script>/gi,
        `<script src="js/$1?v=${versionStamp}"></script>`
    );
    const publicIndexPath = path.join(PUBLIC_DIR, 'index.html');
    const publicLoginPath = path.join(PUBLIC_DIR, 'login.html');
    fs.writeFileSync(publicIndexPath, publicHtml);

    const publicLoginHtml = publicHtml.replace('class="modal-overlay" id="login-modal"', 'class="modal-overlay active forced-login" id="login-modal"');
    fs.writeFileSync(publicLoginPath, publicLoginHtml);

    // Sync Standalone Output to dist/login.html and root login.html (preserve root index.html symlink if present)
    const rootIndexPath = path.join(ROOT_DIR, 'index.html');
    const rootLoginPath = path.join(ROOT_DIR, 'login.html');
    const distLoginPath = path.join(DIST_DIR, 'login.html');
    const standaloneLoginHtml = standaloneHtml.replace('class="modal-overlay" id="login-modal"', 'class="modal-overlay active forced-login" id="login-modal"');
    const isRootIndexSymlink = fs.existsSync(rootIndexPath) && fs.lstatSync(rootIndexPath).isSymbolicLink();
    if (!isRootIndexSymlink) {
        fs.writeFileSync(rootIndexPath, standaloneHtml);
    }
    fs.writeFileSync(rootLoginPath, standaloneLoginHtml);
    fs.writeFileSync(distLoginPath, standaloneLoginHtml);

    console.log(`   ├─ public/index.html & login.html (${formatKB(Buffer.byteLength(publicHtml))})`);
    console.log(`   ├─ public/css/ (${publicCssCount} Granular CSS Files)`);
    console.log(`   ├─ public/js/ (${publicJsCount} Granular JS Files)`);
    console.log(`   ├─ assets/ & favicons synced`);
    console.log(`   └─ index.html & login.html (${formatKB(Buffer.byteLength(standaloneHtml))})`);

    const elapsed = Date.now() - startTime;
    console.log(`\n🎉 Build successfully completed in ${elapsed}ms!\n`);
    if (require.main === module) {
        process.exit(0);
    }
}

if (require.main === module) {
    build();
}

module.exports = { build };

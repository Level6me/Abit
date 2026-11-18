#!/usr/bin/env node

/**
 * @file check.js
 * @description Project integrity, syntax validation, and module consistency checker
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT_DIR = path.resolve(__dirname, '..');
const SRC_DIR = path.join(ROOT_DIR, 'src');

let errors = 0;

console.log('🔍 Running project integrity & syntax checks...\n');

// 1. Check CSS Modules
console.log('📋 [1/5] Checking CSS modules...');
const cssDir = path.join(SRC_DIR, 'css');
if (fs.existsSync(cssDir)) {
    const cssFiles = fs.readdirSync(cssDir).filter(f => f.endsWith('.css'));
    console.log(`   Found ${cssFiles.length} CSS files: ${cssFiles.join(', ')}`);
    cssFiles.forEach(file => {
        const content = fs.readFileSync(path.join(cssDir, file), 'utf8');
        if (content.length === 0) {
            console.error(`   ❌ Warning: Empty CSS file: ${file}`);
            errors++;
        }
    });
} else {
    console.error('   ❌ Error: src/css directory missing!');
    errors++;
}

// 2. Check JS Modules
console.log('\n📋 [2/5] Checking JS modules syntax & structure...');
const jsDir = path.join(SRC_DIR, 'js');
if (fs.existsSync(jsDir)) {
    const jsFiles = fs.readdirSync(jsDir).filter(f => f.endsWith('.js'));
    console.log(`   Found ${jsFiles.length} JS files: ${jsFiles.join(', ')}`);
    jsFiles.forEach(file => {
        const content = fs.readFileSync(path.join(jsDir, file), 'utf8');
        try {
            // Check syntax with VM Script
            new vm.Script(content);
            console.log(`   ✅ ${file} (Valid JavaScript syntax)`);
        } catch (e) {
            console.error(`   ❌ Syntax Error in ${file}: ${e.message}`);
            errors++;
        }
    });
} else {
    console.error('   ❌ Error: src/js directory missing!');
    errors++;
}

// 3. Check HTML Template, Inline Handlers, CSS Variables & i18n Coverage
console.log('\n📋 [3/5] Checking HTML template (src/index.html)...');
const srcHtmlPath = path.join(SRC_DIR, 'index.html');
let htmlContent = '';
if (fs.existsSync(srcHtmlPath)) {
    htmlContent = fs.readFileSync(srcHtmlPath, 'utf8');
    if (htmlContent.includes('id="p-dash"') && htmlContent.includes('id="p-torrents"')) {
        console.log('   ✅ src/index.html verified successfully.');
    } else {
        console.error('   ❌ src/index.html is missing essential root pages!');
        errors++;
    }
} else {
    console.error('   ❌ Error: src/index.html missing!');
    errors++;
}

// 4. Check HTML Inline Handler References & CSS Theme Variable Parity
console.log('\n📋 [4/5] Checking inline JS handlers & CSS theme variable parity...');
if (htmlContent && fs.existsSync(jsDir)) {
    const allJsSource = fs.readdirSync(jsDir)
        .filter(f => f.endsWith('.js') && !f.startsWith('vendor_'))
        .map(f => fs.readFileSync(path.join(jsDir, f), 'utf8'))
        .join('\n');

    const definedFns = new Set();
    let m;
    const fnDefRe = /(?:function\s+([a-zA-Z_$][\w$]*)\s*\(|window\.([a-zA-Z_$][\w$]*)\s*=\s*function)/g;
    while ((m = fnDefRe.exec(allJsSource)) !== null) {
        definedFns.add(m[1] || m[2]);
    }

    const handlerRe = /\son(?:click|change|input|keydown)="([^"]+)"/g;
    const missingHandlers = new Set();
    const callRe = /(?:^|[;({\s!?:])([a-zA-Z_$][\w$]*)\s*\(/g;
    const builtins = new Set(['$', 'jQuery', 'if', 'else', 'typeof', 'return', 'new', 'confirm', 'alert', 'openModal', 'closeModal', 'parseInt', 'parseFloat']);
    while ((m = handlerRe.exec(htmlContent)) !== null) {
        const expr = m[1];
        if (expr.includes('location.reload')) continue;
        let cm;
        while ((cm = callRe.exec(expr)) !== null) {
            const fnName = cm[1];
            if (builtins.has(fnName)) continue;
            if (expr.includes('.' + fnName + '(')) continue; // method call like $.slideUp()
            if (!definedFns.has(fnName)) {
                missingHandlers.add(fnName);
            }
        }
    }
    if (missingHandlers.size > 0) {
        console.error(`   ❌ Undefined inline handler function(s): ${Array.from(missingHandlers).join(', ')}`);
        errors++;
    } else {
        console.log('   ✅ All HTML inline handler functions exist.');
    }
}

const varsPath = path.join(cssDir, 'variables.css');
if (fs.existsSync(varsPath)) {
    const varsCss = fs.readFileSync(varsPath, 'utf8');
    const darkBlock = varsCss.match(/:root\[data-theme="dark"\]\s*\{([^}]*)\}/);
    const lightBlock = varsCss.match(/:root\[data-theme="light"\]\s*\{([^}]*)\}/);
    if (darkBlock && lightBlock) {
        const extractVars = blk => new Set((blk.match(/--[a-zA-Z0-9-]+(?=\s*:)/g) || []));
        const darkVars = extractVars(darkBlock[1]);
        const lightVars = extractVars(lightBlock[1]);
        const missingInDark = [...lightVars].filter(v => !darkVars.has(v));
        const missingInLight = [...darkVars].filter(v => !lightVars.has(v));
        if (missingInDark.length || missingInLight.length) {
            console.error(`   ❌ CSS theme variable mismatch: missing in dark [${missingInDark.join(', ')}], missing in light [${missingInLight.join(', ')}]`);
            errors++;
        } else {
            console.log('   ✅ CSS light/dark theme variables match.');
        }
    }
}

// 5. Check data-i18n coverage against EN_DICT
console.log('\n📋 [5/5] Checking i18n dictionary coverage...');
const i18nPath = path.join(jsDir, 'i18n.js');
if (htmlContent && fs.existsSync(i18nPath)) {
    const i18nContent = fs.readFileSync(i18nPath, 'utf8');
    const i18nAttrRe = /\sdata-i18n(?:-(?:ph|title|opt|html))?="([^"]+)"/g;
    const missingKeys = [];
    let im;
    while ((im = i18nAttrRe.exec(htmlContent)) !== null) {
        const key = im[1];
        if (!i18nContent.includes(`'${key}':`) && !i18nContent.includes(`"${key}":`)) {
            missingKeys.push(key);
        }
    }
    if (missingKeys.length > 0) {
        console.error(`   ❌ Missing EN_DICT keys (${missingKeys.length}): ${missingKeys.join(' | ')}`);
        errors++;
    } else {
        console.log('   ✅ All HTML data-i18n* keys are covered in EN_DICT.');
    }
}

console.log('\n----------------------------------------');
if (errors === 0) {
    console.log('🎉 All checks passed! Project is clean and sound.\n');
    process.exit(0);
} else {
    console.error(`❌ Check completed with ${errors} issue(s).\n`);
    process.exit(1);
}

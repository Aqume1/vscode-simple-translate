const vscode = require('vscode');
const axios = require('axios');

const LANGUAGES =
    [{label: 'English', code: 'en'}, {label: 'Russian', code: 'ru'}];

function activate(context) {
  console.log('Simple Translator activated');

  let disposable = vscode.commands.registerCommand(
      'simple-translator.translate', async function() {
        const editor = vscode.window.activeTextEditor;

        if (!editor) {
          vscode.window.showWarningMessage('No active editor found');
          return;
        }

        const selection = editor.selection;
        const text = editor.document.getText(selection);

        if (!text || text.trim() === '') {
          vscode.window.showWarningMessage('Please select text to translate');
          return;
        }

        const cleanText = text.trim();

        try {
          await vscode.window.withProgress(
              {
                location: vscode.ProgressLocation.Notification,
                title: 'Translating...',
                cancellable: false
              },
              async (progress) => {
                progress.report({increment: 0});

                const targetLanguage = await selectLanguage();
                if (!targetLanguage) return;

                const translatedText =
                    await translateText(cleanText, targetLanguage);
                showTranslationResult(
                    cleanText, translatedText, targetLanguage);

                progress.report({increment: 100});
              });

        } catch (error) {
          vscode.window.showErrorMessage(
              `Translation failed: ${error.message}`);
        }
      });

  context.subscriptions.push(disposable);
}

async function selectLanguage() {
  const selected = await vscode.window.showQuickPick(
      LANGUAGES, {placeHolder: 'Select target language'});

  return selected ? selected.code : null;
}

async function translateText(text, targetLang) {
  try {
    const sourceLang = detectSourceLanguage(text);

    const response = await axios.post(
        'https://libretranslate.de/translate',
        {q: text, source: sourceLang, target: targetLang, format: 'text'},
        {headers: {'Content-Type': 'application/json'}, timeout: 10000});

    if (response.data && response.data.translatedText) {
      return response.data.translatedText;
    } else {
      throw new Error('Invalid response from translation service');
    }

  } catch (error) {
    return await translateWithFallback(text, targetLang);
  }
}

async function translateWithFallback(text, targetLang) {
  try {
    const sourceLang = detectSourceLanguage(text);

    const response =
        await axios.get('https://api.mymemory.translated.net/get', {
          params: {q: text, langpair: `${sourceLang}|${targetLang}`},
          timeout: 10000
        });

    if (response.data && response.data.responseData &&
        response.data.responseData.translatedText) {
      return response.data.responseData.translatedText;
    } else {
      throw new Error('Fallback translation service failed');
    }
  } catch (error) {
    throw new Error(`All translation services failed: ${error.message}`);
  }
}

function detectSourceLanguage(text) {
  const hasCyrillic = /[а-яА-Я]/.test(text);

  if (hasCyrillic) {
    return 'ru';
  } else {
    return 'en';
  }
}

function showTranslationResult(original, translated, language) {
  const panel = vscode.window.createWebviewPanel(
      'translationResult',
      `Translation to ${language === 'en' ? 'English' : 'Russian'}`,
      vscode.ViewColumn.Beside, {enableScripts: true});

  panel.webview.html = `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <style>
                body {
                    padding: 20px;
                    font-family: var(--vscode-font-family);
                    background: var(--vscode-editor-background);
                    color: var(--vscode-editor-foreground);
                }
                .container { max-width: 100%; }
                .header { 
                    background: var(--vscode-badge-background);
                    color: var(--vscode-badge-foreground);
                    padding: 10px;
                    border-radius: 5px;
                    margin-bottom: 20px;
                    font-weight: bold;
                }
                .text-block { 
                    margin-bottom: 20px;
                    padding: 15px;
                    background: var(--vscode-input-background);
                    border: 1px solid var(--vscode-input-border);
                    border-radius: 5px;
                }
                .label { 
                    font-weight: bold;
                    margin-bottom: 10px;
                    color: var(--vscode-textLink-foreground);
                }
                .text { 
                    white-space: pre-wrap;
                    width: 100%;
                    background: transparent;
                    border: none;
                    color: inherit;
                    font-family: inherit;
                    resize: none;
                    min-height: 60px;
                }
                .translated {
                    border-left: 4px solid var(--vscode-textLink-foreground);
                }
                .button {
                    background: var(--vscode-button-background);
                    color: var(--vscode-button-foreground);
                    border: none;
                    padding: 8px 16px;
                    border-radius: 3px;
                    cursor: pointer;
                    margin-right: 10px;
                }
                .button:hover {
                    background: var(--vscode-button-hoverBackground);
                }
                .buttons { margin-top: 20px; display: flex; gap: 10px; }
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">Translation Result</div>
                
                <div class="text-block">
                    <div class="label">Original Text:</div>
                    <textarea class="text" rows="4" readonly>${
      escapeHtml(original)}</textarea>
                </div>
                
                <div class="text-block translated">
                    <div class="label">Translation:</div>
                    <textarea class="text" rows="4" readonly>${
      escapeHtml(translated)}</textarea>
                </div>
                
                <div class="buttons">
                    <button class="button" onclick="copyText('${
      escapeHtml(translated).replace(/'/g, '\\\'')}')">
                        Copy Translation
                    </button>
                </div>
            </div>
            
            <script>
                function copyText(text) {
                    navigator.clipboard.writeText(text);
                    alert('Translation copied to clipboard!');
                }
                
                function escapeHtml(unsafe) {
                    return unsafe
                        .replace(/&/g, "&amp;")
                        .replace(/</g, "&lt;")
                        .replace(/>/g, "&gt;")
                        .replace(/"/g, "&quot;")
                        .replace(/'/g, "&#039;");
                }
            </script>
        </body>
        </html>
    `;
}

function escapeHtml(unsafe) {
  return unsafe.replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
}

function deactivate() {}

module.exports = {
  activate,
  deactivate
};
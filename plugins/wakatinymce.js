/*
 * ╔══════════════════════════════════════════════════════════════════════════════════════╗
 * ║                                                                                      ║
 * ║  ████████╗██╗███╗   ██╗██╗   ██╗███╗   ███╗ ██████╗███████╗                          ║
 * ║  ╚══██╔══╝██║████╗  ██║╚██╗ ██╔╝████╗ ████║██╔════╝██╔════╝                          ║
 * ║     ██║   ██║██╔██╗ ██║ ╚████╔╝ ██╔████╔██║██║     █████╗                            ║
 * ║     ██║   ██║██║╚██╗██║  ╚██╔╝  ██║╚██╔╝██║██║     ██╔══╝                            ║
 * ║     ██║   ██║██║ ╚████║   ██║   ██║ ╚═╝ ██║╚██████╗███████╗                          ║
 * ║     ╚═╝   ╚═╝╚═╝  ╚═══╝   ╚═╝   ╚═╝     ╚═╝ ╚═════╝╚══════╝                          ║
 * ║                                                                                      ║
 * ║  WakaPAC Plugin — WakaTinyMCE (TinyMCE 7)                                            ║
 * ║                                                                                      ║
 * ║  Wraps TinyMCE instances inside PAC containers.                                      ║
 * ║                                                                                      ║
 * ║  The plugin activates when the PAC container is a <textarea> element carrying a      ║
 * ║  data-tinymce attribute. TinyMCE hides the textarea in place and manages its         ║
 * ║  value natively for form submission.                                                 ║
 * ║                                                                                      ║
 * ║  The TinyMCE script is injected automatically on first use and shared across all     ║
 * ║  instances. Components created before the script has loaded are queued and           ║
 * ║  initialized once tinymce is available.                                              ║
 * ║                                                                                      ║
 * ║  Usage:                                                                              ║
 * ║    wakaPAC.use(WakaTinyMCE, { licenseKey: 'your-key' });  // CDN (required)          ║
 * ║    wakaPAC.use(WakaTinyMCE, { src: '/path/to/tinymce.min.js',                        ║
 * ║                               licenseKey: 'no-license-key' });  // self-host         ║
 * ║                                                                                      ║
 * ║  HTML:                                                                               ║
 * ║    <textarea data-pac-id="editor1" data-tinymce name="body"></textarea>              ║
 * ║    <waka-tinymce data-pac-id="editor1" name="body"></waka-tinymce>  (custom elem)    ║
 * ║                                                                                      ║
 * ║  Per-instance TinyMCE config can be passed as the third argument to wakaPAC()        ║
 * ║  under the 'tinymce' key:                                                            ║
 * ║    wakaPAC('editor1', { msgProc }, { tinymce: { toolbar: 'bold italic' } })          ║
 * ║                                                                                      ║
 * ║  Messages dispatched:                                                                ║
 * ║    MSG_EDITOR_READY    — editor is fully initialized; extended.value = initial HTML  ║
 * ║    MSG_EDITOR_ERROR    — script failed to load or tinymce.init() rejected;           ║
 * ║                          extended.message                                            ║
 * ║    MSG_CHANGE          — any data mutation (typing, toolbar, programmatic);          ║
 * ║                          extended.value                                              ║
 * ║    MSG_INPUT           — alias of MSG_CHANGE (dispatched from the same event)        ║
 * ║    MSG_INPUT_COMPLETE  — editing session ended (on blur or after paste);             ║
 * ║                          extended.value                                              ║
 * ║    MSG_PASTE           — fired before paste is inserted; extended.text/html/rtf/     ║
 * ║                          uris/files/availableTypes. Return false to cancel.          ║
 * ║    MSG_SETFOCUS        — editor gained focus                                         ║
 * ║    MSG_KILLFOCUS       — editor lost focus                                           ║
 * ║                                                                                      ║
 * ║  Reactive properties injected on the abstraction:                                    ║
 * ║    value  — current editor HTML; kept current on every change                        ║
 * ║                                                                                      ║
 * ║  API — all methods take pacId as first argument:                                     ║
 * ║    WakaTinyMCE.getValue(pacId)          — returns current HTML string                ║
 * ║    WakaTinyMCE.setValue(pacId, html)    — sets editor content                        ║
 * ║    WakaTinyMCE.focus(pacId)             — focuses the editor                         ║
 * ║    WakaTinyMCE.setReadOnly(pacId, bool) — toggles read-only mode                     ║
 * ║                                                                                      ║
 * ╚══════════════════════════════════════════════════════════════════════════════════════╝
 */
(function () {
    "use strict";

    /** Owns the state and lifecycle of one tiny mceplugin. */
    class TinyMCEPlugin {
        constructor(owner, pac, options = {}) {
            this._owner = owner;
            this._pac = pac;
            this._options = options;
        }

        initialize() {
            const state = this;

            // Resolve the script URL.
            // CDN mode requires licenseKey. Self-hosted mode requires src.
            // If window.tinymce is already present neither is strictly needed.
            if (state._options.src) {
                _scriptSrc = state._options.src;
            } else {
                const key = state._options.licenseKey ?? 'no-license-key';
                _scriptSrc = `${TINYMCE_CDN_BASE}/${key}/tinymce/${TINYMCE_VERSION}/tinymce.min.js`;
            }

            // Build plugin-level TinyMCE config defaults.
            state._defaultEditorConfig = {};

            if (state._options.toolbar !== undefined) {
                state._defaultEditorConfig.toolbar = state._options.toolbar;
            }

            if (state._options.plugins !== undefined) {
                state._defaultEditorConfig.plugins = state._options.plugins;
            }

            if (state._options.language !== undefined) {
                // TinyMCE uses 'language' for the UI locale.
                state._defaultEditorConfig.language = state._options.language;
            }

            if (state._options.height !== undefined) {
                state._defaultEditorConfig.height = state._options.height;
            }

            // Use the public message IDs for delivery as well as comparisons.
            state._msgConstants = {
                MSG_EDITOR_READY: state._owner.MSG_EDITOR_READY,
                MSG_EDITOR_ERROR: state._owner.MSG_EDITOR_ERROR
            };

            return state.createDescriptor();
        }

        createDescriptor() {
            const state = this;

            return {

                /**
                 * Called by WakaPAC after a component is created.
                 * Activates only when the container is a <textarea> with a
                 * data-tinymce attribute.
                 * @param {Object} abstraction - The component's reactive abstraction object
                 * @param {string} pacId       - The data-pac-id of the container
                 * @param {Object} _config     - Component config
                 */
                onComponentCreated(abstraction, pacId, _config) {
                    const container = state._pac.getContainerByPacId(pacId);

                    if (!container) {
                        return;
                    }

                    // Accept either:
                    //   <textarea data-tinymce …>    — classic attribute-based usage
                    //   <waka-tinymce …>              — custom element usage
                    const isCustomElement = container.tagName.toLowerCase() === 'waka-tinymce';
                    const isTextarea      = container instanceof HTMLTextAreaElement;

                    if (!isTextarea && !isCustomElement) {
                        return;
                    }

                    if (isTextarea && !container.hasAttribute('data-tinymce')) {
                        return;
                    }

                    // Merge plugin-level defaults with per-instance overrides.
                    const editorConfig = {
                        ...state._defaultEditorConfig,
                        ..._config.tinymce ?? {}
                    };

                    pluginRuntime.ensureApiLoaded();

                    if (_apiReady) {
                        pluginRuntime.createEditor(abstraction, pacId, state._pac, state._msgConstants, editorConfig);
                    } else {
                        _pendingInits.push({ abstraction, pacId, pac: state._pac, msgConstants: state._msgConstants, editorConfig });
                    }
                },

                /**
                 * Called by WakaPAC when a component is destroyed.
                 * Removes any pending init from the queue, removes the TinyMCE
                 * instance, and removes the registry entry.
                 * @param {string} pacId
                 */
                onComponentDestroyed(pacId) {
                    // Pull from the pending queue if destroyed before script loaded.
                    const pendingIndex = pluginRuntime.findPendingIndex(pacId);

                    if (pendingIndex !== -1) {
                        _pendingInits.splice(pendingIndex, 1);
                    }

                    const entry = _registry.get(pacId);

                    if (!entry) {
                        return;
                    }

                    _registry.delete(pacId);

                    // editor may be null if destroyed while tinymce.init()
                    // is still in flight — the in-flight init_instance_callback
                    // checks _registry and will call editor.remove() itself.
                    if (entry.editor) {
                        entry.editor.remove();
                    }
                }
            };
        }
    }

    /**
     * Owns one TinyMCE instance from tinymce.init() onward and forwards its
     * events to the component as messages.
     */
    class TinyMCESession {
        constructor(pac, pacId, msgConstants, entry, abstraction, editorConfig) {
            this._pac = pac;
            this._pacId = pacId;
            this._msgConstants = msgConstants;
            this._entry = entry;
            this._abstraction = abstraction;
            this._editorConfig = editorConfig;
            this._editor = null;

            this.setup = this.setup.bind(this);
            this.onInitFailed = this.onInitFailed.bind(this);
            this.onInit = this.onInit.bind(this);
            this.onInput = this.onInput.bind(this);
            this.onChange = this.onChange.bind(this);
            this.onPaste = this.onPaste.bind(this);
            this.onFocus = this.onFocus.bind(this);
            this.onBlur = this.onBlur.bind(this);
        }

        /**
         * TinyMCE setup hook: runs the caller's own setup, then wires the events.
         * @param {Object} editor - TinyMCE editor instance
         */
        setup(editor) {
            this._editor = editor;

            // Allow the caller's own setup hook to run first.
            if (typeof this._editorConfig.setup === 'function') {
                this._editorConfig.setup(editor);
            }

            // ── input: MSG_INPUT + MSG_CHANGE ─────────────────────────────
            // Fires on every content mutation (typing, toolbar, setContent).
            editor.on('input', this.onInput);

            // TinyMCE's 'change' fires on blur when content has mutated.
            // We use it as an additional MSG_CHANGE trigger to catch toolbar
            // actions that don't fire 'input' (e.g. insert image via dialog).
            editor.on('change', this.onChange);

            // ── Paste interception: MSG_PASTE ─────────────────────────────
            // We intercept the native 'paste' event so the full ClipboardEvent
            // is available (text, html, rtf, files, uris).
            // event.preventDefault() cancels the paste before TinyMCE processes it.
            // MSG_INPUT_COMPLETE after paste is covered by the existing blur and
            // change listeners, so no PastePostProcess equivalent is needed.
            editor.on('paste', this.onPaste);

            // ── focus ─────────────────────────────────────────────────────
            editor.on('focus', this.onFocus);

            // ── blur: MSG_INPUT_COMPLETE + MSG_KILLFOCUS ──────────────────
            editor.on('blur', this.onBlur);

            // ── init: MSG_EDITOR_READY ────────────────────────────────────
            // The 'init' event inside setup() is the reliable TinyMCE 7 way
            // to know the editor is fully constructed and the UI is in the DOM.
            // init_instance_callback (top-level config) is not reliably called
            // in TinyMCE 7 and is avoided here.
            editor.on('init', this.onInit);
        }

        onInitFailed(error) {
            // tinymce.init() rejects if TinyMCE itself throws during setup.
            _registry.delete(this._pacId);

            this._pac.sendMessage(this._pacId, this._msgConstants.MSG_EDITOR_ERROR, 0, 0, {
                message: error?.message ?? 'TinyMCE failed to initialize'
            });
        }

        onInit() {
            // Component may have been destroyed while init was in flight.
            if (!_registry.has(this._pacId)) {
                this._editor.remove();
                return;
            }

            this._entry.editor = this._editor;

            const initialValue = this._editor.getContent();

            if (this._abstraction) {
                this._abstraction.value = initialValue;
            }

            this._pac.sendMessage(this._pacId, this._msgConstants.MSG_EDITOR_READY, 0, 0, {
                value: initialValue
            });
        }

        onInput() {
            if (!_registry.has(this._pacId)) {
                return;
            }

            const value = this._editor.getContent();
            this._pac.sendMessage(this._pacId, this._pac.MSG_INPUT,  0, 0, { value });
            this._pac.sendMessage(this._pacId, this._pac.MSG_CHANGE, 0, 0, { value });
        }

        onChange() {
            if (!_registry.has(this._pacId)) {
                return;
            }

            const value = this._editor.getContent();
            this._pac.sendMessage(this._pacId, this._pac.MSG_CHANGE, 0, 0, { value });
        }

        onPaste(event) {
            const pac = this._pac;

            if (!_registry.has(this._pacId)) {
                return;
            }

            const clipboardData = event.clipboardData ?? event.originalEvent?.clipboardData;
            const detail = pluginRuntime.buildPasteDetail(clipboardData);
            const domEvent = event.originalEvent ?? event;

            const result = pac.sendMessage(
                this._pacId, pac.MSG_PASTE,
                (domEvent.ctrlKey  ? pac.MK_CONTROL : 0) |
                (domEvent.shiftKey ? pac.MK_SHIFT   : 0) |
                (domEvent.altKey   ? pac.MK_ALT     : 0),
                detail['text/plain'].length,
                detail
            );

            if (result === false) {
                event.preventDefault();
            }
        }

        onFocus() {
            this._pac.sendMessage(this._pacId, this._pac.MSG_SETFOCUS, 0, 0);
        }

        onBlur() {
            if (!_registry.has(this._pacId)) {
                return;
            }

            const value = this._editor.getContent();
            this._pac.sendMessage(this._pacId, this._pac.MSG_INPUT_COMPLETE, 0, 0, { value });
            this._pac.sendMessage(this._pacId, this._pac.MSG_KILLFOCUS, 0, 0);
        }
    }

    const pluginRuntime = {
        /**
         * Injects the TinyMCE script and drains the pending queue once it loads.
         * Safe to call multiple times.
         *
         * If window.tinymce is already on the page (externally loaded), injection
         * is skipped and the queue is drained immediately.
         */
        ensureApiLoaded() {
            if (window.tinymce) {
                _apiReady = true;
                pluginRuntime.drainPendingInits();
                return;
            }

            if (document.getElementById('waka-tinymce-script')) {
                // Already injected; the load handler will drain the queue.
                return;
            }

            const tag = document.createElement('script');
            tag.id  = 'waka-tinymce-script';
            tag.src = _scriptSrc;

            tag.onload = pluginRuntime.onScriptLoad;

            tag.onerror = pluginRuntime.onScriptError;

            (document.head ?? document.body).appendChild(tag);
        },

        /**
         * Marks the API ready once the script has loaded and drains the queue,
         * or fails the queue when the script did not expose window.tinymce.
         */
        onScriptLoad() {
            if (!window.tinymce) {
                pluginRuntime.failPendingInits(
                    'TinyMCE script loaded but window.tinymce is not defined. ' +
                    'Use the official CDN URL or a self-hosted tinymce.min.js build.'
                );

                return;
            }

            _apiReady = true;
            pluginRuntime.drainPendingInits();
        },

        /**
         * Reports a failed script load to every queued component.
         */
        onScriptError() {
            pluginRuntime.failPendingInits('TinyMCE script failed to load');
        },

        /**
         * Sends MSG_EDITOR_ERROR to every queued component and clears the queue.
         * @param {string} message
         */
        failPendingInits(message) {
            for (const pending of _pendingInits) {
                pending.pac.sendMessage(
                    pending.pacId,
                    pending.msgConstants.MSG_EDITOR_ERROR,
                    0, 0,
                    { message: message }
                );
            }

            _pendingInits.length = 0;
        },

        /**
         * Finds the queued init for a component.
         * @param {string} pacId
         * @returns {number} Index in _pendingInits, or -1 when not queued
         */
        findPendingIndex(pacId) {
            for (let i = 0; i < _pendingInits.length; i++) {
                if (_pendingInits[i].pacId === pacId) {
                    return i;
                }
            }

            return -1;
        },

        /**
         * Initializes all queued components now that tinymce is available.
         */
        drainPendingInits() {
            for (const pending of _pendingInits) {
                pluginRuntime.createEditor(
                    pending.abstraction,
                    pending.pacId,
                    pending.pac,
                    pending.msgConstants,
                    pending.editorConfig
                );
            }

            _pendingInits.length = 0;
        },

        /**
         * Checks whether a text/uri-list line holds a URI (not blank, not a comment).
         * @param {string} line
         * @returns {boolean}
         */
        isUriLine(line) {
            return line.length > 0 && !line.startsWith('#');
        },

        /**
         * Reduces a pasted File to the metadata sent in MSG_PASTE.
         * @param {File} file
         * @returns {{name: string, size: number, type: string}}
         */
        describeFile(file) {
            return {name: file.name, size: file.size, type: file.type};
        },

        /**
         * Builds the MSG_PASTE detail object from a native ClipboardData instance.
         * @param {DataTransfer|null} clipboardData
         * @returns {{ 'text/plain': string, 'text/html': string, 'text/rtf': string, 'text/uri-list': string, uris: string[], files: object[], types: string[] }}
         */
        buildPasteDetail(clipboardData) {
            if (!clipboardData) {
                return {'text/plain': '', 'text/html': '', 'text/rtf': '', 'text/uri-list': '', uris: [], files: [], types: []};
            }

            const types = Array.from(clipboardData.types ?? []);
            const uriRaw = clipboardData.getData('text/uri-list') ?? '';

            const uris = uriRaw
                .split(/\r?\n/)
                .filter(pluginRuntime.isUriLine);

            const files = Array.from(clipboardData.files ?? []).map(pluginRuntime.describeFile);

            return {
                'text/plain'   : clipboardData.getData('text/plain') ?? '',
                'text/html'    : clipboardData.getData('text/html')  ?? '',
                'text/rtf'     : clipboardData.getData('text/rtf')   ?? '',
                'text/uri-list': uriRaw,
                uris,
                files,
                types
            };
        },

        /**
         * Instantiates a TinyMCE instance on the container textarea and registers it.
         *
         * TinyMCE behavior notes:
         *
         *   1. tinymce.init() is asynchronous and resolves with an array of editors.
         *      We always pass a single target so we take editors[0].
         *
         *   2. TinyMCE hides (not removes) the source textarea and inserts its own
         *      editor UI after it. The textarea is still in the DOM but display:none.
         *      TinyMCE manages the textarea value natively; no manual sync is needed.
         *
         *   3. The 'input' callback fires on every keystroke and content mutation.
         *      The 'change' callback fires on blur (when content has changed since
         *      focus). We dispatch MSG_INPUT/MSG_CHANGE from 'input' to mirror the
         *      CKEditor 5 wrapper's per-mutation behavior.
         *
         *   4. Paste interception uses the native 'paste' event on the editor so the
         *      full ClipboardEvent is available (text, html, rtf, files, uris).
         *      event.preventDefault() cancels the insertion.
         *
         *   5. focus / blur events are available directly on the TinyMCE editor via
         *      the 'focus' and 'blur' init callbacks.
         *
         *   6. Read-only mode uses editor.mode.set('readonly') / editor.mode.set('design').
         *
         * @param {Object} abstraction
         * @param {string} pacId
         * @param {Object} pac
         * @param {Object} msgConstants
         * @param {Object} editorConfig - Merged plugin-level and per-instance config
         */
        createEditor(abstraction, pacId, pac, msgConstants, editorConfig) {
            const container = pac.getContainerByPacId(pacId);

            // Guard: component may have been destroyed while waiting for the script.
            if (!container || !container.isConnected) {
                return;
            }

            // For the <waka-tinymce> custom element, TinyMCE needs an actual
            // <textarea> to attach to. resolveTextarea() creates one inside the
            // custom element the first time and re-uses it on subsequent calls.
            // For the classic <textarea data-tinymce> pattern this returns the
            // container itself unchanged.
            const textarea = pluginRuntime.resolveTextarea(container);

            // Pre-seed the registry entry so onComponentDestroyed can clean up even
            // if the init promise is still pending.
            const entry = {
                pac,
                editor: null,       // filled once the Promise resolves
                abstraction,
                msgConstants
            };

            _registry.set(pacId, entry);

            // ── tinymce.init() ────────────────────────────────────────────────────
            // We merge the caller's config with the event callbacks we need.
            // 'target' is used instead of 'selector' so we bind to the exact element.
            // The callbacks below are additive — if the caller also passes e.g. an
            // 'init' callback in their editorConfig, it will be overwritten. For most
            // use cases this is acceptable; deep-merge is out of scope here.
            const session = new TinyMCESession(pac, pacId, msgConstants, entry, abstraction, editorConfig);

            window.tinymce.init({
                ...editorConfig,
                target: textarea,
                setup : session.setup
            }).catch(session.onInitFailed);
        },

        /**
         * Resolves the <textarea> that TinyMCE should be initialized on.
         *
         * For the classic usage pattern the container IS the textarea, so it is
         * returned directly. For the <waka-tinymce> custom-element pattern the
         * container is a generic element; a hidden <textarea> is created inside it
         * (or the existing one is re-used on subsequent calls) so that TinyMCE has
         * a proper target and form-submission semantics are preserved.
         *
         * @param {Element} container - The element returned by pac.getContainerByPacId()
         * @returns {HTMLTextAreaElement}
         */
        resolveTextarea(container) {
            // If the container is a textarea, return it
            if (container instanceof HTMLTextAreaElement) {
                return container;
            }

            // Re-use an existing injected textarea if the component is re-created.
            let ta = container.querySelector('textarea[data-waka-tinymce-proxy]');

            if (!ta) {
                ta = document.createElement('textarea');
                ta.setAttribute('data-waka-tinymce-proxy', '');

                // Carry over the name attribute so the field participates in form
                // submission under the same key as the custom element declares.
                if (container.hasAttribute('name')) {
                    ta.name = container.getAttribute('name');
                }

                // Copy initial content
                ta.value = container.innerHTML.trim();

                // Remove inner HTML
                container.innerHTML = '';

                // Add textarea as a child of the custom element
                container.appendChild(ta);
            }

            return ta;
        }
    };

    // Support standalone loading while using the host's plugin base when present.
    const MSG_PLUGIN = globalThis.wakaPAC?.MSG_PLUGIN ?? 0x2000;

    // =========================================================================
    // MESSAGES
    // =========================================================================

    const MSG_EDITOR_READY = MSG_PLUGIN + 0x500;
    const MSG_EDITOR_ERROR = MSG_PLUGIN + 0x501;

    // =========================================================================
    // TinyMCE script bootstrap
    // =========================================================================
    // TinyMCE 7 CDN script URL. Requires an API key from https://www.tiny.cloud/
    // A free plan (unlimited editor loads) is available. Use licenseKey: 'no-license-key'
    // for self-hosted builds where the CDN is not needed.
    //
    // The CDN script exposes window.tinymce. Self-hosted users pass 'src' pointing
    // at their local tinymce.min.js.
    //
    // Unlike CKEditor 5, TinyMCE hides (not removes) the source textarea and
    // manages it natively. No manual sync is needed.
    // =========================================================================

    /**
     * TinyMCE CDN script URL. The API key is appended as a query parameter.
     * @type {string}
     */
    const TINYMCE_CDN_BASE = 'https://cdn.tiny.cloud/1';
    const TINYMCE_VERSION  = '7';

    /**
     * True once window.tinymce is available and ready to use.
     * @type {boolean}
     */
    let _apiReady = false;

    /**
     * Queue of pending component descriptors created before the TinyMCE
     * script finished loading.
     * @type {Array<{ abstraction: Object, pacId: string, pac: Object, msgConstants: Object, editorConfig: Object }>}
     */
    const _pendingInits = [];

    /**
     * The resolved script src captured from createPacPlugin options.
     * @type {string}
     */
    let _scriptSrc = null;  // resolved in createPacPlugin once licenseKey is known

    // =========================================================================
    // Registry
    // =========================================================================

    /**
     * Registry of active TinyMCE components keyed by pacId.
     * @type {Map<string, {
     *   pac:          Object,
     *   editor:       tinymce.Editor,
     *   abstraction:  Object,
     *   msgConstants: Object
     * }>}
     */
    const _registry = new Map();

    // =========================================================================
    // Paste detail helper
    // =========================================================================

    // =========================================================================
    // Editor construction
    // =========================================================================

    // =========================================================================
    // Custom element helper
    // =========================================================================

    // =========================================================================
    // Plugin definition
    // =========================================================================

    window.WakaTinyMCE = {
        // Message IDs are available before wakaPAC.use(), relative to MSG_PLUGIN.
        MSG_EDITOR_READY: MSG_EDITOR_READY,
        MSG_EDITOR_ERROR: MSG_EDITOR_ERROR,

        /**
         * Called on plugin initialization through wakaPAC.use()
         * @param {Object} pac
         * @param {Object} options
         * @returns {{ onComponentCreated(Object, string, Object): void, onComponentDestroyed(string): void }}
         */
        createPacPlugin(pac, options = {}) {
            return new TinyMCEPlugin(this, pac, options).initialize();
        },

        // =====================================================================
        // Public API — all methods take pacId as first argument
        // =====================================================================

        /**
         * Returns the current HTML content of the editor.
         * @param {string} pacId
         * @returns {string|undefined}
         */
        getValue(pacId) {
            return _registry.get(pacId)?.editor?.getContent();
        },

        /**
         * Sets the editor content.
         * TinyMCE's setContent() triggers the 'change' event, which dispatches
         * MSG_CHANGE. MSG_INPUT is not fired for programmatic updates (TinyMCE
         * does not fire 'input' on setContent) — this matches user expectations.
         * @param {string} pacId
         * @param {string} html
         */
        setValue(pacId, html) {
            const entry = _registry.get(pacId);

            if (!entry?.editor) {
                return;
            }

            entry.editor.setContent(html);
        },

        /**
         * Focuses the editor.
         * @param {string} pacId
         */
        focus(pacId) {
            _registry.get(pacId)?.editor?.focus();
        },

        /**
         * Toggles read-only mode on the editor.
         *
         * TinyMCE 6+ uses editor.mode.set('readonly') / editor.mode.set('design').
         * In earlier versions the API was editor.setMode('readonly'), which is
         * still supported as an alias in TinyMCE 7.
         *
         * @param {string}  pacId
         * @param {boolean} readOnly
         */
        setReadOnly(pacId, readOnly) {
            const entry = _registry.get(pacId);

            if (!entry?.editor) {
                return;
            }

            entry.editor.mode.set(readOnly ? 'readonly' : 'design');
        }
    };

    window.wakaTinyMCE = window.WakaTinyMCE;
})();

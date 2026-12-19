
		(async () => {
			try {
				window.__eagPrepareInlineAssets();
				// Compile once so worker instances can reuse the module.
				let tv;
				try {
					if (typeof window.__eaglerWasmGCInstantiate !== "function") {
						throw new Error("worker-bootstrap.js helper missing");
					}
                    let module;
                    async function compileImage(name) {
                      const url = name + '?v=jm-perf-1';
                      try {
                        return await WebAssembly.compileStreaming(fetch(url), {builtins:['js-string']});
                      } catch (error) {
                        const response = await fetch(url);
                        return WebAssembly.compile(await response.arrayBuffer(), {builtins:['js-string']});
                      }
                    }
                    // Compile the client first, bounding peak decoded-image memory.
                    module = await compileImage('classes.wasm');
                    window.__eaglerWasmModule = module;
                    window.__eaglerMeshWasmModule = window.eaglercraftXOpts.meshWorkers
                      ? await compileImage('mesh-worker.wasm') : null;
                    window.__eagReleaseInlineWasm('mesh-worker.wasm');
                    let serverPromise;
                    window.__joeyPrepareServer = function () {
                      if (!serverPromise) {
                        window.__joeyLoaderStats.serverCompiles++;
                        serverPromise = compileImage('server-worker.wasm').then(function (compiled) {
                          window.__eaglerServerWasmModule = compiled;
                          window.__eagReleaseInlineWasm('server-worker.wasm');
                          return compiled;
                        });
                      }
                      return serverPromise;
                    };
                    // Native code checks this flag before requesting the worker URL.
                    // Our Worker bridge replaces it with a real module before boot.
                    window.__eaglerServerWasmModule = window.eaglercraftXOpts.serverWorker
                      ? {joeyDeferred:true} : null;
                    window.__log.push('L:[Joey loader] client/mesh ready; server compilation deferred');
					window.__eaglerWasmRuntimeURL = null;
					window.__eaglerWasmWorkerBootstrapURL = (window.__eaglerInlineWorkerBlobURL || new URL("worker-bootstrap.js", location.href).href);
					if (typeof window.__eaglerWasmServerWorkerBootstrapURL !== "string") {
						window.__eaglerWasmServerWorkerBootstrapURL = window.__eaglerWasmWorkerBootstrapURL;
					}
					tv = await window.__eaglerWasmGCInstantiate(module, { installImports(i) {} });
				} catch (helperErr) {
					// Fall back to TeaVM loading without workers.
					window.__log.push("W:[shell] compile-once path unavailable (" + helperErr + "); TeaVM.wasmGC.load fallback (workers disabled)");
					window.__eaglerWasmModule = null;
					window.__eaglerMeshWasmModule = null;
					window.__eaglerServerWasmModule = null;
					tv = await TeaVM.wasmGC.load("classes.wasm?v=49cbfb0a01b2374b", { installImports(i) {} });
					window.__log.push("L:[shell] wasm compileStreaming path OK");
				}
                window.__eagReleaseInlineWasm('classes.wasm');
				window.__loaded = true;
				window.__eaglerCrashJournal.stage("wasm-instantiated");
				window.__tv = tv; // Exposes Wasm memory to diagnostics.
				window.__log.push("L:[shell] wasm compiled + instantiated");
				const main = tv.exports && tv.exports.main;
				if (typeof main !== "function") { window.__log.push("E:[shell] no exports.main"); return; }

				// Remove the splash after the first frame.
				const load = document.getElementById("loading_screen");
				const t0 = Date.now();
				let eagtekGone = false;
				(function poll() {
					const crashed = document.querySelector("._eaglercraftX_crash_element");
					if (crashed !== null || Date.now() - t0 > 300000) {
						if (load && load.parentNode) { load.parentNode.removeChild(load); }
						document.body.style.backgroundColor = "black";
						return;
					}
					// The first real frame is Minecraft's native red Mojang loading
					// overlay. Fade the 1.8 Wasm-GC shell away to reveal it.
					if (!eagtekGone && window.__eaglerGameReady === true) {
						window.__eaglerCrashJournal.stage("game-ready");
						eagtekGone = true;
						if (load) {
							load.classList.add("is-ready");
							setTimeout(function () { load.style.display = "none"; }, 200);
						}
						document.body.style.backgroundColor = "black";
						return;
					}
					setTimeout(poll, 150);
				})();

				// Let the early-load layer paint before synchronous startup.
				setTimeout(() => {
					try {
						window.__eaglerCrashJournal.stage("java-main");
						main([]);
						window.__log.push("L:[shell] main([]) returned");
					} catch (e) {
						window.__err = (e && (e.name + ": " + e.message)) || String(e);
						console.error("SHELL_ERR " + window.__err + (e && e.stack ? "\n" + e.stack : ""));
						window.__eaglerShowShellCrash(e);
					}
				}, 60);
			} catch (e) {
				window.__err = (e && (e.name + ": " + e.message)) || String(e);
				console.error("SHELL_ERR " + window.__err + (e && e.stack ? "\n" + e.stack : ""));
				window.__eaglerShowShellCrash(e);
			}
		})();
	
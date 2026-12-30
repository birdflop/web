# Changelog

## [0.4.1](https://github.com/birdflop/web/compare/analyze-v0.4.0...analyze-v0.4.1) (2026-12-30)


### Bug Fixes

* **analyze:** handle missing report sections and malformed samples ([884b404](https://github.com/birdflop/web/commit/884b40496aacec317e9f83fe27f836cf97372c72))
* **analyze:** handle missing report sections and malformed samples ([d62c552](https://github.com/birdflop/web/commit/d62c552e923b47c231b9b4ad84b5b92fbd4975c7))
* **analyze:** handle partial reports, heap sizes and pasted links ([1580736](https://github.com/birdflop/web/commit/1580736c08f67c882e77791598d13cb7c04ffbe3))
* **analyze:** preserve reports when version metadata is unavailable ([871d234](https://github.com/birdflop/web/commit/871d234ba1aa9a56cce03efa5e11ab7565fdee4d))
* **analyze:** preserve reports when version metadata is unavailable ([583e433](https://github.com/birdflop/web/commit/583e4330b3674581b4e999026e4ce258927859fc))


### Code Refactoring

* move some elements to luminescent ui ([e4f2e72](https://github.com/birdflop/web/commit/e4f2e727a2ff9750d5be302c448c658de0357072))

## [0.4.0](https://github.com/birdflop/web/compare/analyze-v0.3.0...analyze-v0.4.0) (2026-07-24)


### Features

* add simulation-distance analysis, update Aikar's flag URLs, refine error handling, and improve profiling logic ([1e3b752](https://github.com/birdflop/web/commit/1e3b752abbd2d4b6678eb60fd69645df0214a11d))

## [0.3.0](https://github.com/birdflop/web/compare/analyze-v0.2.0...analyze-v0.3.0) (2026-07-23)


### Features

* version bump ([0e871b8](https://github.com/birdflop/web/commit/0e871b8482baf43cfcd192c9f8c8ea4cc15679a7))
* version bump? ([f3a131e](https://github.com/birdflop/web/commit/f3a131e492fb9f4370b94014cd1c03c3157d5991))


### Bug Fixes

* test publish ([dbf3257](https://github.com/birdflop/web/commit/dbf325770bd5608074db5060ba873732e08418b0))


### Code Refactoring

* extract analyze util into a dedicated package ([2643fc9](https://github.com/birdflop/web/commit/2643fc9f5c83319f6bf893b23be422e889554b62))

## [0.2.0](https://github.com/birdflop/web/compare/v0.1.0...v0.2.0) (2026-07-23)


### Features

* version bump ([0e871b8](https://github.com/birdflop/web/commit/0e871b8482baf43cfcd192c9f8c8ea4cc15679a7))
* version bump? ([f3a131e](https://github.com/birdflop/web/commit/f3a131e492fb9f4370b94014cd1c03c3157d5991))


### Bug Fixes

* test publish ([dbf3257](https://github.com/birdflop/web/commit/dbf325770bd5608074db5060ba873732e08418b0))


### Code Refactoring

* extract analyze util into a dedicated package ([2643fc9](https://github.com/birdflop/web/commit/2643fc9f5c83319f6bf893b23be422e889554b62))

## [0.1.0] - Initial release

### Features

- `analyzeProfile` — analyze a Spark profiler report
- `analyzeTimings` — analyze a Paper timings report
- `collector` — report analyzed IDs to a collector endpoint
- Full config rule sets for bukkit, spigot, paper (timings & profile), pufferfish, purpur, and plugins

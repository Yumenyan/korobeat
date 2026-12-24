// three.js の全マテリアルに「道の曲がり」を注入する。カメラ空間で奥ほどずらすだけなので影や当たり判定には影響しない。
import * as T from '../../vendor/three.min.js';
export const G = { uBend: { value: new T.Vector2() }, uTime: { value: 0 }, uBeat: { value: 0 }, uMood: { value: 0 }, uLow: { value: 0 }, uHigh: { value: 0 }, uBall: { value: new T.Vector4(0, 0.3, 0, 1) }, uRip: { value: [new T.Vector4(0, 0, 9, 0), new T.Vector4(0, 0, 9, 0), new T.Vector4(0, 0, 9, 0)] } };
const C = T.ShaderChunk;
C.common += '\nuniform vec2 uBend;\n#ifndef KB_NOTIME\nuniform float uTime, uBeat, uMood, uLow, uHigh;\n#endif\n';
// 軽い画質では模様の計算を粗くする。物を作り直す直前に呼ぶ
export const setLite = on => { C.common = C.common.replace('#define KB_LITE\n', ''); if (on) C.common = '#define KB_LITE\n' + C.common; };
C.project_vertex = C.project_vertex.replace('mvPosition = modelViewMatrix * mvPosition;', `mvPosition = modelViewMatrix * mvPosition;
	if ( isPerspectiveMatrix( projectionMatrix ) ) { float kbD = max( 0.0, - mvPosition.z - 7.0 ); kbD = min( kbD, 150.0 ); mvPosition.xy += uBend * kbD * kbD; }`);
// 計算できない値が1画素でも出るとにじみの処理で広がるため、出口で止める
C.opaque_fragment += '\nif ( any( isnan( gl_FragColor.rgb ) ) || any( isinf( gl_FragColor.rgb ) ) ) gl_FragColor.rgb = diffuseColor.rgb * 0.5;\ngl_FragColor.rgb = min( gl_FragColor.rgb, vec3( 60.0 ) );\n';
export function bindGlobals(shader) { for (const k in G) shader.uniforms[k] = G[k]; }
T.Material.prototype.onBeforeCompile = function (s) { bindGlobals(s); };
export { T };

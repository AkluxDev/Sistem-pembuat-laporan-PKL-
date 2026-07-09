/**
 * Login & Onboarding UX Module for PKL Report Builder
 * Kebutuhan Arsitektur: Menangani overlay tanpa merusak struktur internal Flask & Autosave.
 * * Update: Background animation replaced with Three.js Antigravity Particles.
 * Theme updated to Cartoon & Doodle style.
 */

// NOTE FOR FLASK / NON-BUNDLED PROJECTS: 
// Jika Anda meng-copy file ini ke proyek Flask tanpa bundler (Webpack/Vite), 
// silakan HAPUS baris import di bawah ini agar browser tidak error, karena
// script ini akan mengunduh Three.js secara otomatis dari CDN jika tidak terdeteksi.
import * as THREE from "https://unpkg.com/three@0.179.1/build/three.module.js";

// Ensure THREE is assigned globally so that window.THREE is available
if (typeof window !== 'undefined' && typeof window.THREE === 'undefined') {
    window.THREE = THREE;
}

// ==========================================================================
// THREE.JS ANTIGRAVITY PARTICLES SIMULATION
// ==========================================================================

// 1D Value Noise implementation
class ValueNoise {
    constructor() {
        this.MAX_VERTICES = 256;
        this.MAX_VERTICES_MASK = this.MAX_VERTICES - 1;
        this.amplitude = 1;
        this.scale = 1;
        this.r = [];
        for (let e = 0; e < this.MAX_VERTICES; ++e) {
            this.r.push(Math.random());
        }
    }
    getVal(e) {
        let t = e * this.scale;
        let i = Math.floor(t);
        let r = t - i;
        let o = r * r * (3 - 2 * r);
        let s = i % this.MAX_VERTICES_MASK;
        let a = (s + 1) % this.MAX_VERTICES_MASK;
        let l = this.lerp(this.r[s], this.r[a], o);
        return l * this.amplitude;
    }
    lerp(e, t, i) {
        return e * (1 - i) + t * i;
    }
}

// Bridson's algorithm for Poisson Disk Sampling
class PoissonDiskSampling {
    constructor(options) {
        this.shape = options.shape;
        this.minDistance = options.minDistance;
        this.maxDistance = options.maxDistance || options.minDistance * 2;
        this.tries = options.tries || 30;
        this.width = this.shape[0];
        this.height = this.shape[1];
    }
    fill() {
        const r = this.minDistance;
        const cellSize = r / Math.sqrt(2);
        const gridWidth = Math.ceil(this.width / cellSize);
        const gridHeight = Math.ceil(this.height / cellSize);
        const grid = new Array(gridWidth * gridHeight).fill(null);
        const active = [];
        const points = [];

        const insertPoint = (p) => {
            const x = p[0], y = p[1];
            const col = Math.floor(x / cellSize);
            const row = Math.floor(y / cellSize);
            grid[col + row * gridWidth] = p;
            active.push(p);
            points.push(p);
        };

        insertPoint([Math.random() * this.width, Math.random() * this.height]);

        while (active.length > 0) {
            const idx = Math.floor(Math.random() * active.length);
            const p = active[idx];
            let found = false;

            for (let i = 0; i < this.tries; i++) {
                const theta = Math.random() * Math.PI * 2;
                const dist = r + Math.random() * r;
                const newX = p[0] + dist * Math.cos(theta);
                const newY = p[1] + dist * Math.sin(theta);

                if (newX >= 0 && newX < this.width && newY >= 0 && newY < this.height) {
                    const col = Math.floor(newX / cellSize);
                    const row = Math.floor(newY / cellSize);
                    let ok = true;

                    for (let checkCol = Math.max(0, col - 2); checkCol <= Math.min(gridWidth - 1, col + 2); checkCol++) {
                        for (let checkRow = Math.max(0, row - 2); checkRow <= Math.min(gridHeight - 1, row + 2); checkRow++) {
                            const other = grid[checkCol + checkRow * gridWidth];
                            if (other) {
                                const d = Math.hypot(newX - other[0], newY - other[1]);
                                if (d < r) {
                                    ok = false;
                                    break;
                                }
                            }
                        }
                        if (!ok) break;
                    }

                    if (ok) {
                        insertPoint([newX, newY]);
                        found = true;
                        break;
                    }
                }
            }

            if (!found) {
                active.splice(idx, 1);
            }
        }
        return points;
    }
}

// Exact Simplex Noise Shader chunks
const simplexNoiseShader = `
      vec3 permute(vec3 x) { return mod(((x*34.0)+1.0)*x, 289.0); }
      vec4 permute(vec4 x){return mod(((x*34.0)+1.0)*x, 289.0);}
      float permute(float x){return floor(mod(((x*34.0)+1.0)*x, 289.0));}
      vec4 taylorInvSqrt(vec4 r){return 1.79284291400159 - 0.85373472095314 * r;}
      float taylorInvSqrt(float r){return 1.79284291400159 - 0.85373472095314 * r;}

      float snoise(vec2 v){
        const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                -0.577350269189626, 0.024390243902439);
        vec2 i  = floor(v + dot(v, C.yy) );
        vec2 x0 = v -   i + dot(i, C.xx);
        vec2 i1;
        i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
        vec4 x12 = x0.xyxy + C.xxzz;
        x12.xy -= i1;
        i = mod(i, 289.0);
        vec3 p = permute( permute( i.y + vec3(0.0, i1.y, 1.0 ))
        + i.x + vec3(0.0, i1.x, 1.0 ));
        vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy),
          dot(x12.zw,x12.zw)), 0.0);
        m = m*m ;
        m = m*m ;
        vec3 x = 2.0 * fract(p * C.www) - 1.0;
        vec3 h = abs(x) - 0.5;
        vec3 ox = floor(x + 0.5);
        vec3 a0 = x - ox;
        m *= 1.79284291400159 - 0.85373472095314 * ( a0*a0 + h*h );
        vec3 g;
        g.x  = a0.x  * x0.x  + h.x  * x0.y;
        g.yz = a0.yz * x12.xz + h.yz * x12.yw;
        return 130.0 * dot(m, g);
      }

      float snoise(vec3 v){
        const vec2  C = vec2(1.0/6.0, 1.0/3.0) ;
        const vec4  D = vec4(0.0, 0.5, 1.0, 2.0);
        vec3 i  = floor(v + dot(v, C.yyy) );
        vec3 x0 =   v - i + dot(i, C.xxx) ;
        vec3 g = step(x0.yzx, x0.xyz);
        vec3 l = 1.0 - g;
        vec3 i1 = min( g.xyz, l.zxy );
        vec3 i2 = max( g.xyz, l.zxy );
        vec3 x1 = x0 - i1 + 1.0 * C.xxx;
        vec3 x2 = x0 - i2 + 2.0 * C.xxx;
        vec3 x3 = x0 - 1. + 3.0 * C.xxx;
        i = mod(i, 289.0 );
        vec4 p = permute( permute( permute(
                  i.z + vec4(0.0, i1.z, i2.z, 1.0 ))
                + i.y + vec4(0.0, i1.y, i2.y, 1.0 ))
                + i.x + vec4(0.0, i1.x, i2.x, 1.0 ));
        float n_ = 1.0/7.0;
        vec3  ns = n_ * D.wyz - D.xzx;
        vec4 j = p - 49.0 * floor(p * ns.z *ns.z);
        vec4 x_ = floor(j * ns.z);
        vec4 y_ = floor(j - 7.0 * x_ );
        vec4 x = x_ *ns.x + ns.yyyy;
        vec4 y = y_ *ns.x + ns.yyyy;
        vec4 h = 1.0 - abs(x) - abs(y);
        vec4 b0 = vec4( x.xy, y.xy );
        vec4 b1 = vec4( x.zw, y.zw );
        vec4 s0 = floor(b0)*2.0 + 1.0;
        vec4 s1 = floor(b1)*2.0 + 1.0;
        vec4 sh = -step(h, vec4(0.0));
        vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy ;
        vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww ;
        vec3 p0 = vec3(a0.xy,h.x);
        vec3 p1 = vec3(a0.zw,h.y);
        vec3 p2 = vec3(a1.xy,h.z);
        vec3 p3 = vec3(a1.zw,h.w);
        vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2, p2), dot(p3,p3)));
        p0 *= norm.x;
        p1 *= norm.y;
        p2 *= norm.z;
        p3 *= norm.w;
        vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
        m = m * m;
        return 42.0 * dot( m*m, vec4( dot(p0,x0), dot(p1,x1),
                                      dot(p2,x2), dot(p3,x3) ) );
      }
`;

const linearMap = (n, e, t, i, r) => (n - e) * (r - i) / (t - e) + i;

class AntigravityParticles {
    constructor(container) {
        this.container = container;
        this.theme = "light";
        this.pixelRatio = window.devicePixelRatio || 1;
        this.particlesScale = 0.59;
        this.density = 230;
        this.ringWidth = 0.006;
        this.ringWidth2 = 0.107;
        this.ringDisplacement = 0.62;
        this.cameraZoom = 3.1;

        this.clock = new THREE.Clock();
        this.time = 0;
        this.lastTime = 0;
        this.dt = 0;
        this.everRendered = false;

        this.cursorPos = new THREE.Vector2(0, 0);
        this.ringPos = new THREE.Vector2(0, 0);
        this.mouse = new THREE.Vector2(0, 0);
        this.intersectionPoint = new THREE.Vector3(0, 0, 0);
        this.isIntersecting = false;
        this.mouseIsOver = false;

        // Binding methods untuk memudahkan cleanup event listener
        this._onMouseMoveBound = this.onMouseMove.bind(this);
        this._onWindowResizeBound = this.onWindowResize.bind(this);

        this.init();
    }

    init() {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0xffffff);

        this.camera = new THREE.PerspectiveCamera(40, this.container.offsetWidth / this.container.offsetHeight, 0.1, 1000);
        this.camera.position.z = this.cameraZoom;

        this.renderer = new THREE.WebGLRenderer({
            antialias: true,
            alpha: true,
            powerPreference: "high-performance",
            preserveDrawingBuffer: true,
            stencil: false,
            precision: "highp"
        });
        this.renderer.setSize(this.container.offsetWidth, this.container.offsetHeight);
        this.renderer.setPixelRatio(this.pixelRatio);
        this.container.appendChild(this.renderer.domElement);

        this.raycaster = new THREE.Raycaster();
        this.raycastPlane = new THREE.Mesh(
            new THREE.PlaneGeometry(12.5, 12.5),
            new THREE.MeshBasicMaterial({ color: 0xff0000, visible: false, side: THREE.DoubleSide })
        );
        this.scene.add(this.raycastPlane);

        this.colorControls = {
            color1: "#2c64ed", 
            color2: "#f84242", 
            color3: "#ffcf03"  
        };
        this.colorScheme = 1; 

        this.noise = new ValueNoise();
        this.initParticles();

        window.addEventListener("mousemove", this._onMouseMoveBound);
        window.addEventListener("resize", this._onWindowResizeBound);
    }

    onMouseMove(e) {
        if(!this.renderer) return;
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        if (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) {
            this.mouseIsOver = true;
        } else {
            this.mouseIsOver = false;
        }
    }

    onWindowResize() {
        if(!this.container || !this.renderer) return;
        const width = this.container.offsetWidth;
        const height = this.container.offsetHeight;
        this.renderer.setSize(width, height);
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        if (this.renderMaterial) {
            this.renderMaterial.uniforms.uRez.value.set(width, height);
            this.renderMaterial.needsUpdate = true;
        }
    }

    initParticles() {
        this.size = 256;
        this.length = this.size * this.size;

        const minDistance = linearMap(this.density, 0, 300, 10, 2);
        const maxDistance = linearMap(this.density, 0, 300, 11, 3);
        const pds = new PoissonDiskSampling({
            shape: [500, 500],
            minDistance: minDistance,
            maxDistance: maxDistance,
            tries: 20
        });
        const points = pds.fill();

        this.pointsData = [];
        for (let i = 0; i < points.length; i++) {
            this.pointsData.push(points[i][0] - 250, points[i][1] - 250);
        }
        this.count = this.pointsData.length / 2;

        const data = new Float32Array(this.length * 4);
        for (let i = 0; i < this.count; i++) {
            const r = i * 4;
            data[r + 0] = this.pointsData[i * 2 + 0] * (1 / 250);
            data[r + 1] = this.pointsData[i * 2 + 1] * (1 / 250);
            data[r + 2] = 0;
            data[r + 3] = 0;
        }

        this.posTex = new THREE.DataTexture(data, this.size, this.size, THREE.RGBAFormat, THREE.FloatType);
        this.posTex.needsUpdate = true;

        this.rt1 = new THREE.WebGLRenderTarget(this.size, this.size, {
            wrapS: THREE.RepeatWrapping,
            wrapT: THREE.RepeatWrapping,
            minFilter: THREE.NearestFilter,
            magFilter: THREE.NearestFilter,
            format: THREE.RGBAFormat,
            type: THREE.HalfFloatType,
            depthBuffer: false,
            stencilBuffer: false
        });

        this.rt2 = this.rt1.clone();

        this.renderer.setRenderTarget(this.rt1);
        this.renderer.setClearColor(0x000000, 0);
        this.renderer.clear();
        this.renderer.setRenderTarget(this.rt2);
        this.renderer.setClearColor(0x000000, 0);
        this.renderer.clear();
        this.renderer.setRenderTarget(null);

        this.simScene = new THREE.Scene();
        this.simCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

        this.simMaterial = new THREE.ShaderMaterial({
            uniforms: {
                uPosition: { value: this.posTex },
                uPosRefs: { value: this.posTex },
                uRingPos: { value: new THREE.Vector2(0, 0) },
                uRingRadius: { value: 0.2 },
                uDeltaTime: { value: 0 },
                uRingWidth: { value: 0.05 },
                uRingWidth2: { value: 0.015 },
                uRingDisplacement: { value: this.ringDisplacement },
                uTime: { value: 0 }
            },
            vertexShader: `void main() { gl_Position = vec4(position, 1.0); }`,
            fragmentShader: `
              precision highp float;
              uniform sampler2D uPosition;
              uniform sampler2D uPosRefs;
              uniform vec2 uRingPos;
              uniform float uTime;
              uniform float uDeltaTime;
              uniform float uRingRadius;
              uniform float uRingWidth;
              uniform float uRingWidth2;
              uniform float uRingDisplacement;
              ${simplexNoiseShader}
              void main() {
                vec2 simTexCoords = gl_FragCoord.xy / vec2(${this.size.toFixed(1)}, ${this.size.toFixed(1)});
                vec4 pFrame = texture2D(uPosition, simTexCoords);
                float scale = pFrame.z;
                float velocity = pFrame.w;
                vec2 refPos = texture2D(uPosRefs, simTexCoords).xy;
                float time = uTime * .5;
                vec2 curentPos = refPos;
                vec2 pos = pFrame.xy;
                pos *= .8;
                float dist = distance(curentPos.xy, uRingPos);
                float noise0 = snoise(vec3(curentPos.xy * .2 + vec2(18.4924, 72.9744), time * 0.5));
                float dist1 = distance(curentPos.xy + (noise0 * .005), uRingPos);
                float t = smoothstep(uRingRadius - (uRingWidth * 2.), uRingRadius, dist) - smoothstep(uRingRadius, uRingRadius + uRingWidth, dist1);
                float t2 = smoothstep(uRingRadius - (uRingWidth2 * 2.), uRingRadius, dist) - smoothstep(uRingRadius, uRingRadius + uRingWidth2, dist1);
                float t3 = smoothstep(uRingRadius + uRingWidth2, uRingRadius, dist);
                t = pow(t, 2.);
                t2 = pow(t2, 3.);
                t += t2 * 3.;
                t += t3 * .4;
                t += snoise(vec3(curentPos.xy * 30. + vec2(11.4924, 12.9744), time * 0.5)) * t3 * .5;
                float nS = snoise(vec3(curentPos.xy * 2. + vec2(18.4924, 72.9744), time * 0.5));
                t += pow((nS + 1.5) * .5, 2.) * .6;
                float noise1 = snoise(vec3(curentPos.xy * 4. + vec2(88.494, 32.4397), time * 0.35));
                float noise2 = snoise(vec3(curentPos.xy * 4. + vec2(50.904, 120.947), time * 0.35));
                float noise3 = snoise(vec3(curentPos.xy * 20. + vec2(18.4924, 72.9744), time * .5));
                float noise4 = snoise(vec3(curentPos.xy * 20. + vec2(50.904, 120.947), time * .5));
                vec2 disp = vec2(noise1, noise2) * .03;
                disp += vec2(noise3, noise4) * .005;
                disp.x += sin((refPos.x * 20.) + (time * 4.)) * .02 * clamp(dist, 0., 1.);
                disp.y += cos((refPos.y * 20.) + (time * 3.)) * .02 * clamp(dist, 0., 1.);
                pos -= (uRingPos - (curentPos + disp)) * pow(t2, .75) * uRingDisplacement;
                float scaleDiff = t - scale;
                scaleDiff *= .2;
                scale += scaleDiff;
                vec2 finalPos = curentPos + disp + (pos * .25);
                velocity *= .5;
                velocity += scale * .25;
                vec4 frame = vec4(finalPos, scale, velocity);
                gl_FragColor = frame;
              }
            `
        });

        const simMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.simMaterial);
        this.simScene.add(simMesh);

        const geometry = new THREE.BufferGeometry();
        const uvs = new Float32Array(this.count * 2);
        const positions = new Float32Array(this.count * 3);
        const seeds = new Float32Array(this.count * 4);

        for (let i = 0; i < this.count; i++) {
            const u = i % this.size;
            const v = Math.floor(i / this.size);
            uvs[i * 2] = u / this.size;
            uvs[i * 2 + 1] = v / this.size;
        }

        for (let i = 0; i < this.count; i++) {
            seeds[i * 4 + 0] = Math.random();
            seeds[i * 4 + 1] = Math.random();
            seeds[i * 4 + 2] = Math.random();
            seeds[i * 4 + 3] = Math.random();
        }

        geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
        geometry.setAttribute("seeds", new THREE.BufferAttribute(seeds, 4));

        this.particleScale = (this.container.offsetWidth / this.pixelRatio / 2000) * this.particlesScale;

        this.renderMaterial = new THREE.ShaderMaterial({
            uniforms: {
                uPosition: { value: this.posTex },
                uTime: { value: 0 },
                uColor1: { value: new THREE.Color(this.colorControls.color1) },
                uColor2: { value: new THREE.Color(this.colorControls.color2) },
                uColor3: { value: new THREE.Color(this.colorControls.color3) },
                uAlpha: { value: 1.0 },
                uRingPos: { value: new THREE.Vector2(0, 0) },
                uRez: { value: new THREE.Vector2(this.container.offsetWidth, this.container.offsetHeight) },
                uParticleScale: { value: this.particleScale },
                uPixelRatio: { value: this.pixelRatio },
                uColorScheme: { value: this.colorScheme }
            },
            vertexShader: `
              precision highp float;
              attribute vec4 seeds;
              uniform sampler2D uPosition;
              uniform float uTime;
              uniform float uParticleScale;
              uniform float uPixelRatio;
              uniform int uColorScheme;
              varying vec4 vSeeds;
              varying float vVelocity;
              varying vec2 vLocalPos;
              varying vec2 vScreenPos;
              varying float vScale;
              ${simplexNoiseShader}
              void main() {
                vec4 pos = texture2D(uPosition, uv);
                vSeeds = seeds;
                float noiseX = snoise(vec3(vec2(pos.xy * 10.), uTime * .2 + 100.));
                float noiseY = snoise(vec3(vec2(pos.xy * 10.), uTime * .2));
                float noiseX2 = snoise(vec3(vec2(pos.xy * .5), uTime * .15 + 45.));
                float noiseY2 = snoise(vec3(vec2(pos.xy * .5), uTime * .15 + 87.));
                float cDist = length(pos.xy) * 1.;
                float progress = 0.0;
                float t = smoothstep(progress - .25, progress, cDist) - smoothstep(progress, progress + .25, cDist);
                t *= smoothstep(1., .0, cDist);
                pos.xy *= 1. + (t * .02);
                float dist = smoothstep(0., 0.9, pos.w);
                float uIsHovering = 1.0; 
                dist = mix(0., dist, uIsHovering);
                pos.y += noiseY * 0.005 * dist;
                pos.x += noiseX * 0.005 * dist;
                pos.y += noiseY2 * 0.02;
                pos.x += noiseX2 * 0.02;
                vVelocity = pos.w;
                vScale = pos.z;
                vLocalPos = pos.xy;
                vec4 viewSpace  = modelViewMatrix * vec4(vec3(pos.xy, 0.), 1.0);
                gl_Position = projectionMatrix * viewSpace;
                vScreenPos = gl_Position.xy;
                float minScale = .25;
                minScale += float(uColorScheme) * .75;
                gl_PointSize = ((vScale * 7.) * (uPixelRatio * 0.5) * uParticleScale) + (minScale * uPixelRatio);
              }
            `,
            fragmentShader: `
              precision highp float;
              varying vec4 vSeeds;
              varying vec2 vScreenPos;
              varying vec2 vLocalPos;
              varying float vScale;
              varying float vVelocity;
              uniform vec3 uColor1;
              uniform vec3 uColor2;
              uniform vec3 uColor3;
              uniform vec2 uRingPos;
              uniform vec2 uRez;
              uniform float uAlpha;
              uniform float uTime;
              uniform int uColorScheme;
              ${simplexNoiseShader}
              float sdRoundBox( in vec2 p, in vec2 b, in vec4 r ) {
                r.xy = (p.x>0.0)?r.xy : r.zw;
                r.x  = (p.y>0.0)?r.x  : r.y;
                vec2 q = abs(p)-b+r.x;
                return min(max(q.x,q.y),0.0) + length(max(q,0.0)) - r.x;
              }
              vec2 rotate(vec2 v, float a) {
                float s = sin(a);
                float c = cos(a);
                mat2 m = mat2(c, s, -s, c);
                return m * v;
              }
              void main() {
                float uBorderSize = 0.2;
                float ratio = uRez.x / uRez.y;
                float noiseAngle = snoise(vec3(vLocalPos * 10. + vec2(18.4924, 72.9744), uTime * .85));
                float noiseColor = snoise(vec3(vLocalPos * 2. + vec2(74.664, 91.556), uTime * .5));
                noiseColor = (noiseColor + 1.) * .5;
                float angle = atan(vLocalPos.y - uRingPos.y, vLocalPos.x - uRingPos.x);
                vec2 uv = gl_PointCoord.xy;
                uv -= vec2(0.5);
                uv.y *= -1.;
                uv = rotate(uv, -angle + (noiseAngle * .5));
                vec2 tuv = vScreenPos;
                tuv = rotate(tuv, uTime * 1.);
                tuv.y *= 1./ratio;
                tuv += .5;
                float h = 0.8;
                float progress = smoothstep(0., .75, pow(noiseColor, 2.));
                vec3 col = mix(mix(uColor1, uColor2, progress/h), mix(uColor2, uColor3, (progress - h)/(1.0 - h)), step(h, progress));
                vec3 color = col;
                float dist = sqrt(dot(uv, uv));
                float dr = .5;
                float t = smoothstep(dr+(uBorderSize + .0001), dr-uBorderSize, dist);
                t = clamp(t, 0., 1.);
                float rounded = sdRoundBox(uv, vec2(0.5, 0.2), vec4(.25));
                rounded = smoothstep(.1, 0., rounded);
                float a = uAlpha * rounded * smoothstep(0.1, 0.2, vScale);
                if(a < 0.01){ discard; }
                color = clamp(color, 0., 1.);
                color = mix(color, color * clamp(vVelocity, 0., 1.), float(uColorScheme));
                gl_FragColor = vec4(color, clamp(a, 0., 1.));
              }
            `,
            transparent: true,
            depthTest: false,
            depthWrite: false
        });

        this.mesh = new THREE.Points(geometry, this.renderMaterial);
        this.mesh.position.set(0, 0, 0);
        this.mesh.scale.set(5, 5, 5);
        this.scene.add(this.mesh);
    }

    render() {
        if(!this.renderer) return;
        
        this.dt = this.clock.getDelta();
        this.time += this.dt;

        this.raycaster.setFromCamera(this.mouse, this.camera);
        const intersects = this.raycaster.intersectObject(this.raycastPlane);
        if (intersects.length > 0 && this.mouseIsOver) {
            this.intersectionPoint.copy(intersects[0].point);
            this.isIntersecting = true;
        } else {
            this.isIntersecting = false;
        }

        const t = (this.noise.getVal(this.time * 0.66 + 94.234) - 0.5) * 2;
        const i = (this.noise.getVal(this.time * 0.75 + 21.028) - 0.5) * 2;

        this.cursorPos.set(t * 0.2, i * 0.1);
        if (this.isIntersecting) {
            this.cursorPos.set(this.intersectionPoint.x * 0.175 + t * 0.1, this.intersectionPoint.y * 0.175 + i * 0.1);
            this.ringPos.set(
                this.ringPos.x + (this.cursorPos.x - this.ringPos.x) * 0.02,
                this.ringPos.y + (this.cursorPos.y - this.ringPos.y) * 0.02
            );
        } else {
            this.cursorPos.set(t * 0.2, i * 0.1);
            this.ringPos.set(
                this.ringPos.x + (this.cursorPos.x - this.ringPos.x) * 0.01,
                this.ringPos.y + (this.cursorPos.y - this.ringPos.y) * 0.01
            );
        }

        const width = this.renderer.domElement.width;
        this.particleScale = (width / this.pixelRatio / 2000) * this.particlesScale;

        this.simMaterial.uniforms.uPosition.value = this.everRendered ? this.rt1.texture : this.posTex;
        this.simMaterial.uniforms.uTime.value = this.time;
        this.simMaterial.uniforms.uDeltaTime.value = this.dt;
        this.simMaterial.uniforms.uRingRadius.value = 0.175 + Math.sin(this.time * 1.0) * 0.03 + Math.cos(this.time * 3.0) * 0.02;
        this.simMaterial.uniforms.uRingPos.value = this.ringPos;
        this.simMaterial.uniforms.uRingWidth.value = this.ringWidth;
        this.simMaterial.uniforms.uRingWidth2.value = this.ringWidth2;
        this.simMaterial.uniforms.uRingDisplacement.value = this.ringDisplacement;

        this.renderer.setRenderTarget(this.rt2);
        this.renderer.render(this.simScene, this.simCamera);
        this.renderer.setRenderTarget(null);

        this.renderMaterial.uniforms.uPosition.value = this.rt2.texture;
        this.renderMaterial.uniforms.uTime.value = this.time;
        this.renderMaterial.uniforms.uRingPos.value = this.ringPos;
        this.renderMaterial.uniforms.uParticleScale.value = this.particleScale;

        this.renderer.clear();
        this.renderer.render(this.scene, this.camera);

        let temp = this.rt1;
        this.rt1 = this.rt2;
        this.rt2 = temp;
        this.everRendered = true;
    }

    // Fungsi destroy yang ditambahkan agar tidak membocorkan memori
    destroy() {
        window.removeEventListener("mousemove", this._onMouseMoveBound);
        window.removeEventListener("resize", this._onWindowResizeBound);
        if (this.renderer) {
            this.renderer.dispose();
            if(this.renderer.domElement && this.renderer.domElement.parentNode) {
                this.renderer.domElement.remove();
            }
        }
        this.renderer = null;
    }
}

// ==========================================================================
// CORE AUTHENTICATION ONBOARDING UX MODULE 
// ==========================================================================

export function initLoginUI(isAuthenticated, googleLoginUrl = '/login') {
    // Hard guard: do not let background/UI init break the actual Google login link
    try {

    // 1. Sinkronisasi Indikator Autosave Terlebih Dahulu di Navbar
    updateNavbarIndicator(isAuthenticated);

    // 2. Evaluasi Kondisi Akses
    if (isAuthenticated) return;
    if (sessionStorage.getItem('guest_mode_selected') === 'true') return null;

    // 3. Bangun dan Suntikkan DOM Overlay Onboarding secara Dinamis
    injectOnboardingMarkup(googleLoginUrl);

    // 4. Inisialisasi Elemen Penting dan Event Handlers
    const overlay = document.getElementById('login-onboarding-overlay');
    const card1 = document.getElementById('paper-card-step1');
    const card2 = document.getElementById('paper-card-step2');
    const btnSkipStep1 = document.getElementById('btn-skip-step1');
    const btnGuestConfirm = document.getElementById('btn-guest-confirm');

    // 5. Inisialisasi animasi background Three.js Antigravity Particles
    const bgContainer = overlay.querySelector('.login-bg-interactive');
    let particleBackground = null;
    let animationFrameId = null;

    if (bgContainer) {
        const initParticles = () => {
            try {
                // Buat instance partikel
                particleBackground = new AntigravityParticles(bgContainer);
                
                // Mulai loop animasi KHUSUS untuk instance ini
                const animateParticles = () => {
                    if (!document.getElementById('login-onboarding-overlay')) return;
                    animationFrameId = requestAnimationFrame(animateParticles);
                    if (particleBackground) {
                        particleBackground.render();
                    }
                };
                animateParticles();
            } catch (bgErr) {
                console.warn('[login] background particle init failed:', bgErr);
            }
        };

        if (typeof window.THREE !== 'undefined') {
            initParticles();
        } else {
            console.log('[login] THREE not found on window, loading dynamically from CDN...');
            const script = document.createElement('script');
            script.src = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
            script.onload = () => {
                console.log('[login] Three.js loaded from CDN successfully');
                initParticles();
            };
            script.onerror = () => {
                console.warn('[login] Failed to load Three.js from CDN; background remains static white');
            };
            document.head.appendChild(script);
        }
    }

    // Tampilkan Overlay dengan transisi yang halus
    document.body.classList.add('onboarding-active');
    setTimeout(() => overlay.classList.add('active'), 50);

    // KARTU 1 -> KARTU 2
    btnSkipStep1.addEventListener('click', () => {
        card1.classList.add('card-slide-out');
        card1.classList.remove('active');
        card2.classList.add('active');

        const speechBubble = overlay.querySelector('.doodle-speech-bubble');
        if (speechBubble) {
            speechBubble.innerHTML = 'Eits, jangan sampai hilang ya! ⚠️💾';
        }

        setTimeout(() => {
            card1.style.display = 'none';
        }, 1200); 
    });

    // MASUK MODE TAMU & TUTUP OVERLAY
    btnGuestConfirm.addEventListener('click', () => {
        sessionStorage.setItem('guest_mode_selected', 'true');
        card2.classList.add('card-slide-out');
        card2.classList.remove('active');
        overlay.classList.remove('active');
        document.body.classList.remove('onboarding-active');
        updateNavbarIndicator(false);

        // Hapus elemen secara permanen dan matikan animasi
        setTimeout(() => {
            if (animationFrameId) cancelAnimationFrame(animationFrameId);
            if (particleBackground) particleBackground.destroy();
            overlay.remove();
        }, 1200);
    });

    // MASCOT PENCIL INTERACTION
    const mascot = document.getElementById('mascot-pencil');
    if (mascot) {
        mascot.addEventListener('click', () => {
            mascot.classList.add('mascot-flip');
            const bubble = mascot.querySelector('.doodle-speech-bubble');
            if (bubble) {
                const comments = [
                    "Aww! Jangan dicubit! ✏️💥",
                    "Hahaha itu geli! 😂🎨",
                    "Aku terbalik! 🌀✨",
                    "Tetap semangat ya! 📓🔥",
                    "Google Login aman & cepat! 🚀",
                    "Biar datamu awet di cloud! ☁️"
                ];
                bubble.innerHTML = comments[Math.floor(Math.random() * comments.length)];
            }
            setTimeout(() => mascot.classList.remove('mascot-flip'), 600);
        });
    }

    // LIGHTBULB INTERACTION
    const lightbulb = document.getElementById('doodle-lightbulb');
    if (lightbulb) {
        lightbulb.addEventListener('click', () => {
            lightbulb.classList.add('lightbulb-sparkle');
            const rays = lightbulb.querySelectorAll('.ray-line');
            rays.forEach(ray => {
                ray.style.strokeWidth = '5px';
                ray.style.stroke = '#ffd966';
            });
            setTimeout(() => {
                lightbulb.classList.remove('lightbulb-sparkle');
                rays.forEach(ray => {
                    ray.style.strokeWidth = '3px';
                    ray.style.stroke = '#000000';
                });
            }, 500);
        });
    }

    // PAPERPLANE INTERACTION
    const paperplane = document.getElementById('doodle-paperplane');
    if (paperplane) {
        paperplane.addEventListener('click', () => {
            paperplane.classList.add('plane-fly-click');
            setTimeout(() => {
                paperplane.classList.remove('plane-fly-click');
            }, 1000);
        });
    }

    // COFFEE MUGS JIGGLE
    const coffeeMugs = overlay.querySelectorAll('.doodle-coffeemug');
    coffeeMugs.forEach(mug => {
        mug.addEventListener('click', () => {
            mug.style.transform = 'scale(1.25) rotate(-15deg)';
            setTimeout(() => {
                mug.style.transform = '';
            }, 400);
        });
    });

    setupAccessibilityGuard(overlay);

    return {
        destroy() {
            if (animationFrameId) cancelAnimationFrame(animationFrameId);
            if (particleBackground) particleBackground.destroy();
            overlay.remove();
            document.body.classList.remove('onboarding-active');
        }
    };
    }

    catch (err) {
        console.warn('[login] initLoginUI failed (but Google link should still work):', err);
        // Best-effort overlay show/hide is intentionally skipped.
        return { destroy() {} };
    }
}

function injectOnboardingMarkup(googleLoginUrl) {
    if (document.getElementById('login-onboarding-overlay')) return;
    const overlayHTML = `
        <div id="login-onboarding-overlay" class="login-overlay" role="dialog" aria-modal="true" aria-labelledby="card-title-text">
            <div class="login-bg-interactive" aria-hidden="true"></div>
            
            <div class="paper-container">
                <div id="paper-card-step1" class="paper-card active">
                    <svg class="doodle-element doodle-cloud" viewBox="0 0 100 60" fill="none">
                        <path d="M20 40 C 10 40, 5 30, 15 20 C 15 10, 35 5, 45 15 C 55 5, 75 5, 80 18 C 90 15, 95 30, 85 40 C 95 50, 75 55, 65 48 C 55 55, 35 55, 20 40 Z" fill="#ffffff" stroke="#000000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
                        <path d="M38 28 A 2 2 0 0 0 42 28" stroke="#000000" stroke-width="2.5" stroke-linecap="round"/>
                        <path d="M58 28 A 2 2 0 0 0 62 28" stroke="#000000" stroke-width="2.5" stroke-linecap="round"/>
                        <path d="M46 35 C 48 39, 52 39, 54 35" stroke="#000000" stroke-width="2.5" stroke-linecap="round" fill="none"/>
                        <circle cx="34" cy="33" r="2" fill="#ff595e" />
                        <circle cx="66" cy="33" r="2" fill="#ff595e" />
                    </svg>
                    <svg class="doodle-element doodle-star" viewBox="0 0 24 24" fill="none">
                        <path d="M12 2L14.5 9H22L16 13.5L18.5 21L12 16.5L5.5 21L8 13.5L2 9H9.5L12 2Z" fill="#ffca3a" stroke="#000000" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
                    </svg>
                    <svg class="doodle-element doodle-lightbulb" id="doodle-lightbulb" viewBox="0 0 100 100" fill="none">
                        <circle cx="50" cy="45" r="25" fill="#ffd966" opacity="0.15" class="lightbulb-glow"/>
                        <path d="M 35,45 C 35,25 65,25 65,45 C 65,55 58,60 58,68 L 42,68 C 42,60 35,55 35,45 Z" fill="#ffca3a" stroke="#000000" stroke-width="3" stroke-linejoin="round"/>
                        <rect x="44" y="68" width="12" height="6" fill="#cccccc" stroke="#000000" stroke-width="2"/>
                        <rect x="46" y="74" width="8" height="4" fill="#666666" stroke="#000000" stroke-width="2"/>
                        <path d="M 46,55 Q 50,45 54,55" stroke="#000000" stroke-width="2" stroke-linecap="round" fill="none"/>
                        <path d="M 45,55 L 43,62 M 55,55 L 57,62" stroke="#000000" stroke-width="1.5" stroke-linecap="round"/>
                        <circle cx="45" cy="42" r="2.5" fill="#ffffff" stroke="#000000" stroke-width="1.5"/>
                        <circle cx="45" cy="42" r="1" fill="#000000"/>
                        <circle cx="55" cy="42" r="2.5" fill="#ffffff" stroke="#000000" stroke-width="1.5"/>
                        <circle cx="55" cy="42" r="1" fill="#000000"/>
                        <path d="M 48,48 Q 50,50 52,48" stroke="#000000" stroke-width="1.5" stroke-linecap="round" fill="none"/>
                        <line x1="50" y1="12" x2="50" y2="19" stroke="#000000" stroke-width="3" stroke-linecap="round" class="ray-line"/>
                        <line x1="22" y1="26" x2="28" y2="31" stroke="#000000" stroke-width="3" stroke-linecap="round" class="ray-line"/>
                        <line x1="78" y1="26" x2="72" y2="31" stroke="#000000" stroke-width="3" stroke-linecap="round" class="ray-line"/>
                        <line x1="16" y1="45" x2="23" y2="45" stroke="#000000" stroke-width="3" stroke-linecap="round" class="ray-line"/>
                        <line x1="84" y1="45" x2="77" y2="45" stroke="#000000" stroke-width="3" stroke-linecap="round" class="ray-line"/>
                    </svg>
                    <svg class="doodle-element doodle-paperplane" id="doodle-paperplane" viewBox="0 0 100 100" fill="none">
                        <path d="M 15,45 L 85,20 L 50,75 L 43,53 Z" fill="#ffffff" stroke="#000000" stroke-width="3" stroke-linejoin="round"/>
                        <path d="M 85,20 L 43,53 L 43,65 L 53,58 L 50,75" fill="#f0f0f0" stroke="#000000" stroke-width="2.5" stroke-linejoin="round"/>
                        <path d="M 43,53 L 85,20" stroke="#000000" stroke-width="2.5" stroke-linecap="round"/>
                    </svg>
                    <svg class="doodle-element doodle-pointer-arrow" viewBox="0 0 80 80" fill="none">
                        <path d="M 15,15 Q 45,15 60,45" stroke="#000000" stroke-width="3.5" stroke-linecap="round" fill="none"/>
                        <path d="M 62,32 L 60,45 L 47,43" stroke="#000000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="#ffca3a"/>
                    </svg>
                    <svg class="doodle-element doodle-coffeemug" viewBox="0 0 80 80" fill="none">
                        <path d="M 30,12 Q 33,6 30,2" stroke="#000000" stroke-width="2" stroke-linecap="round" fill="none" class="steam-line-1"/>
                        <path d="M 38,12 Q 41,6 38,2" stroke="#000000" stroke-width="2" stroke-linecap="round" fill="none" class="steam-line-2"/>
                        <path d="M 46,12 Q 49,6 46,2" stroke="#000000" stroke-width="2" stroke-linecap="round" fill="none" class="steam-line-3"/>
                        <path d="M 22,20 L 54,20 Q 54,60 48,64 L 28,64 Q 22,60 22,20 Z" fill="#1982c4" stroke="#000000" stroke-width="3" stroke-linejoin="round"/>
                        <path d="M 54,28 C 66,28 66,48 54,48" stroke="#000000" stroke-width="3" stroke-linecap="round" fill="none"/>
                        <circle cx="32" cy="36" r="2.5" fill="#ffffff" stroke="#000000" stroke-width="1"/>
                        <circle cx="32" cy="36" r="1" fill="#000000"/>
                        <circle cx="44" cy="36" r="2.5" fill="#ffffff" stroke="#000000" stroke-width="1"/>
                        <circle cx="44" cy="36" r="1" fill="#000000"/>
                        <path d="M 36,42 Q 38,45 40,42" stroke="#000000" stroke-width="1.5" stroke-linecap="round" fill="none"/>
                    </svg>
                    <div class="paper-content-wrapper">
                        <h2 id="card-title-text" class="paper-title">Selamat Datang</h2>
                        <p class="paper-subtitle">
                            Masuk dengan Google agar laporan Anda tersimpan aman di cloud, terhindar dari resiko kehilangan data, dan bisa diakses lewat perangkat apa pun.
                        </p>
                    </div>
                    <div class="btn-paper-group">
                        <a href="${googleLoginUrl}" class="btn-paper-primary" id="btn-login-google-1">
                            <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor">
                                <path d="M17.64 9.2c0-.63-.06-1.25-.16-1.84H9v3.47h4.84c-.21 1.12-.84 2.07-1.79 2.7v2.24h2.9c1.69-1.55 2.69-3.85 2.69-6.57z" fill="#4285F4"/>
                                <path d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.9-2.24c-.8.54-1.84.87-3.06.87-2.35 0-4.34-1.58-5.05-3.72H.95v2.3C2.43 15.98 5.48 18 9 18z" fill="#34A853"/>
                                <path d="M3.95 10.73A5.4 5.4 0 0 1 3.6 9c0-.6.1-1.18.27-1.73V4.97H.95A8.99 8.99 0 0 0 0 9c0 1.47.36 2.87.95 4.13l3-2.4z" fill="#FBBC05"/>
                                <path d="M9 3.58c1.32 0 2.5.45 3.44 1.35L15 2.4A8.99 8.99 0 0 0 9 0C5.48 0 2.43 2.02.95 4.97l3 2.4C4.66 5.16 6.65 3.58 9 3.58z" fill="#EA4335"/>
                            </svg>
                            Masuk dengan Google
                        </a>
                        <button type="button" class="btn-paper-secondary" id="btn-skip-step1">Lewati untuk Sekarang</button>
                    </div>
                </div>

                <div id="paper-card-step2" class="paper-card">
                    <svg class="doodle-element doodle-heart" viewBox="0 0 24 24" fill="none">
                        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" fill="#ff595e" stroke="#000000" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
                    </svg>
                    <svg class="doodle-element doodle-star" viewBox="0 0 24 24" fill="none">
                        <path d="M12 2L14.5 9H22L16 13.5L18.5 21L12 16.5L5.5 21L8 13.5L2 9H9.5L12 2Z" fill="#ffca3a" stroke="#000000" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
                    </svg>
                    <svg class="doodle-element doodle-coffeemug" viewBox="0 0 80 80" fill="none">
                        <path d="M 30,12 Q 33,6 30,2" stroke="#000000" stroke-width="2" stroke-linecap="round" fill="none" class="steam-line-1"/>
                        <path d="M 38,12 Q 41,6 38,2" stroke="#000000" stroke-width="2" stroke-linecap="round" fill="none" class="steam-line-2"/>
                        <path d="M 46,12 Q 49,6 46,2" stroke="#000000" stroke-width="2" stroke-linecap="round" fill="none" class="steam-line-3"/>
                        <path d="M 22,20 L 54,20 Q 54,60 48,64 L 28,64 Q 22,60 22,20 Z" fill="#6a4c93" stroke="#000000" stroke-width="3" stroke-linejoin="round"/>
                        <path d="M 54,28 C 66,28 66,48 54,48" stroke="#000000" stroke-width="3" stroke-linecap="round" fill="none"/>
                        <circle cx="32" cy="36" r="2.5" fill="#ffffff" stroke="#000000" stroke-width="1"/>
                        <circle cx="32" cy="36" r="1" fill="#000000"/>
                        <circle cx="44" cy="36" r="2.5" fill="#ffffff" stroke="#000000" stroke-width="1"/>
                        <circle cx="44" cy="36" r="1" fill="#000000"/>
                        <path d="M 36,42 Q 38,45 40,42" stroke="#000000" stroke-width="1.5" stroke-linecap="round" fill="none"/>
                    </svg>
                    <div class="paper-content-wrapper">
                        <h2 class="paper-title">Yakin Lewati?</h2>
                        <p class="paper-subtitle danger-alert-box">
                            ⚠️ <strong>PENTING:</strong> Laporan disimpan di browser perangkat ini. Jika cache dibersihkan atau ganti HP/laptop, laporan Anda <strong>akan hilang permanen</strong>.
                        </p>
                    </div>
                    <div class="btn-paper-group">
                        <a href="${googleLoginUrl}" class="btn-paper-primary" id="btn-login-google-2">
                            Masuk dengan Google
                        </a>
                        <button type="button" class="btn-paper-primary btn-paper-outline" id="btn-guest-confirm">
                            Lanjut Tanpa Login
                        </button>
                    </div>
                </div>

                <div class="doodle-mascot-wrapper" id="mascot-pencil">
                    <div class="doodle-speech-bubble">
                        Simpan laporanmu di cloud! ☁️✨
                    </div>
                    <svg class="doodle-pencil" viewBox="0 0 100 120" fill="none">
                        <path d="M 35,20 L 65,20 L 65,80 L 50,110 L 35,80 Z" fill="#ffca3a" stroke="#000000" stroke-width="3" stroke-linejoin="round"/>
                        <path d="M 35,80 L 65,80 L 50,110 Z" fill="#f4e3b1" stroke="#000000" stroke-width="2.5" stroke-linejoin="round"/>
                        <path d="M 45,100 L 55,100 L 50,110 Z" fill="#000000" stroke="#000000" stroke-width="2"/>
                        <path d="M 35,20 C 35,10 65,10 65,20 Z" fill="#ff595e" stroke="#000000" stroke-width="3"/>
                        <rect x="35" y="20" width="30" height="8" fill="#cccccc" stroke="#000000" stroke-width="2.5"/>
                        <circle cx="43" cy="50" r="7" fill="#ffffff" stroke="#000000" stroke-width="2.5"/>
                        <circle cx="43" cy="50" r="3" fill="#000000"/>
                        <circle cx="41" cy="48" r="1.2" fill="#ffffff"/>
                        <circle cx="57" cy="50" r="7" fill="#ffffff" stroke="#000000" stroke-width="2.5"/>
                        <circle cx="57" cy="50" r="3" fill="#000000"/>
                        <circle cx="55" cy="48" r="1.2" fill="#ffffff"/>
                        <ellipse cx="38" cy="58" rx="3.5" ry="2" fill="#ff595e" opacity="0.6"/>
                        <ellipse cx="62" cy="58" rx="3.5" ry="2" fill="#ff595e" opacity="0.6"/>
                        <path d="M 47,58 Q 50,62 53,58" stroke="#000000" stroke-width="2.5" stroke-linecap="round" fill="none"/>
                        <path class="mascot-left-hand" d="M 35,55 Q 25,50 20,55" stroke="#000000" stroke-width="3" stroke-linecap="round" fill="none"/>
                        <path class="mascot-right-hand" d="M 65,55 Q 75,50 82,42" stroke="#000000" stroke-width="3" stroke-linecap="round" fill="none"/>
                    </svg>
                </div>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', overlayHTML);

    const overlay = document.getElementById('login-onboarding-overlay');
    const originalNavbar = document.querySelector('.navbar-custom');
    if (overlay && originalNavbar) {
        const clonedNavbar = originalNavbar.cloneNode(true);
        clonedNavbar.setAttribute('id', 'overlay-navbar');
        clonedNavbar.style.position = 'absolute';
        clonedNavbar.style.top = '0';
        clonedNavbar.style.left = '0';
        clonedNavbar.style.width = '100%';
        clonedNavbar.style.zIndex = '5';

        // Safe-rename all IDs present inside the cloned navbar to avoid page conflicts
        clonedNavbar.querySelectorAll('[id]').forEach(el => {
            const originalId = el.getAttribute('id');
            el.setAttribute('id', `overlay-${originalId}`);
        });

        // Ensure the login box inside the navbar is hidden in the overlay
        const clonedLoginBox = clonedNavbar.querySelector('[id^="overlay-navLoginBox"]');
        if (clonedLoginBox) {
            clonedLoginBox.style.display = 'none';
        }

        overlay.insertBefore(clonedNavbar, overlay.firstChild);
    }
}

function setupAccessibilityGuard(overlay) {
    const handleKeydown = (e) => {
        if (e.key === 'Escape' && document.body.classList.contains('onboarding-active')) {
            e.preventDefault();
        }
    };
    window.addEventListener('keydown', handleKeydown, true);

    overlay.addEventListener('keydown', (e) => {
        if (e.key !== 'Tab') return;
        const activeCard = overlay.querySelector('.paper-card.active');
        if (!activeCard) return;

        const focusableElements = activeCard.querySelectorAll('a, button');
        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];

        if (e.shiftKey) {
            if (document.activeElement === firstElement) {
                lastElement.focus();
                e.preventDefault();
            }
        } else {
            if (document.activeElement === lastElement) {
                firstElement.focus();
                e.preventDefault();
            }
        }
    });

    setTimeout(() => {
        const primaryBtn = document.getElementById('btn-login-google-1');
        if (primaryBtn) primaryBtn.focus();
    }, 100);
}



function updateNavbarIndicator(isAuthenticated) {
    // Jika tidak terautentikasi dan mode tamu belum dipilih (berarti sedang di onboarding/overlay login), sembunyikan atau jangan tampilkan indikator
    if (!isAuthenticated && sessionStorage.getItem('guest_mode_selected') !== 'true') {
        const badgeContainer = document.getElementById('autosave-status-container');
        if (badgeContainer) {
            badgeContainer.style.display = 'none';
        }
        return;
    }

    let badgeContainer = document.getElementById('autosave-status-container');
    if (!badgeContainer) {
        const navbar = document.querySelector('nav') || document.querySelector('.navbar') || document.getElementById('app-navbar');
        if (!navbar) return;
        badgeContainer = document.createElement('div');
        badgeContainer.id = 'autosave-status-container';
        navbar.appendChild(badgeContainer);
    }

    // Pastikan container terlihat jika ditampilkan kembali
    badgeContainer.style.display = '';

    if (isAuthenticated) {
        badgeContainer.className = "autosave-status-badge cloud";
        badgeContainer.title = "Semua perubahan tersimpan permanen di cloud database Anda";
        badgeContainer.innerHTML = `
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color:#8ac926"><path d="M17.5 19A5.5 5.5 0 0 0 18 8h-1.26A8 8 0 1 0 4 15.25"></path><path d="M8 16a4 4 0 1 0 8 0"></path></svg>
            <span style="font-weight:700; font-size:12px; margin-left:5px;">Tersimpan di akun</span>
        `;
    } else {
        badgeContainer.className = "autosave-status-badge browser";
        badgeContainer.title = "Data disimpan lokal di penyimpanan internal browser perangkat ini";
        badgeContainer.innerHTML = `
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color:#ffca3a"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>
            <span style="font-weight:700; font-size:12px; margin-left:5px;">Tersimpan di browser</span>
        `;
    }
}
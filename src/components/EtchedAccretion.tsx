import { useEffect, useRef, type ReactNode } from "react";

/**
 * Etched Accretion — standalone WebGL2 implementation for the BTrade intro.
 * No OGL, texture assets, or other rendering dependencies.
 */
type Props = {
  className?: string;
  intensity?: number;
  interactive?: boolean;
  children?: ReactNode;
};

const VERTEX = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2( 3.0, -1.0),
  vec2(-1.0,  3.0)
);
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
out vec4 outColor;
in vec2 vUv;
uniform vec2 uResolution;
uniform vec2 uMouse;
uniform float uTime;
uniform float uDown;
uniform float uIntensity;

#define PI 3.14159265359

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(13.7, 7.1);
    a *= 0.5;
  }
  return v;
}
mat2 rotate2d(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}
float lineGlow(float d, float w) {
  return exp(-pow(d / w, 2.0));
}

void main() {
  vec2 aspect = vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
  vec2 uv = (vUv - 0.5) * aspect;
  vec2 mouse = (uMouse - 0.5) * aspect;
  float t = uTime;
  float pointer = clamp(length(mouse), 0.0, 0.9);

  // A restrained parallax field: cursor movement bends the lens and disk.
  float tilt = -0.16 + mouse.x * 0.20 + sin(t * 0.12) * 0.018;
  vec2 p = rotate2d(tilt) * (uv - mouse * 0.035);
  p.y += mouse.y * 0.012;
  vec2 disk = vec2(p.x, p.y * 2.12);
  float r = length(disk);
  float a = atan(disk.y, disk.x);

  float cloud = fbm(vec2(a * 2.6, r * 8.0 - t * 0.20));
  float inner = 0.105 + 0.006 * sin(a * 6.0 + t * 0.7);
  float outer = 0.48 + (cloud - 0.5) * 0.055;
  float disc = smoothstep(inner - 0.025, inner + 0.035, r)
             * (1.0 - smoothstep(outer - 0.025, outer + 0.045, r));
  float innerGlow = exp(-pow((r - 0.125) / 0.025, 2.0));
  float midGlow = exp(-pow((r - 0.235) / 0.14, 2.0));
  float outerRim = exp(-pow((r - outer) / 0.018, 2.0));

  // Dense etched orbital filaments, moving at different angular velocities.
  float spiralA = sin(a * 37.0 + r * 175.0 - t * 1.65 + cloud * 8.0);
  float spiralB = sin(a * 79.0 - r * 305.0 + t * 1.1 + cloud * 4.0);
  float etched = pow(0.5 + 0.5 * spiralA, 11.0);
  float fineEtch = pow(0.5 + 0.5 * spiralB, 17.0);
  float streaks = pow(0.5 + 0.5 * sin(r * 440.0 - a * 14.0 + t * 2.7), 22.0);
  float bands = pow(0.5 + 0.5 * sin((fbm(disk * 27.0 + t * 0.025) - 0.5) * 54.0), 12.0);
  float hotStream = pow(0.5 + 0.5 * sin(a * 8.0 - r * 70.0 - t * 1.9), 7.0);

  // Event horizon and photon ring.
  float sphereR = length(p - vec2(0.0, 0.002));
  float horizon = 1.0 - smoothstep(0.078, 0.084, sphereR);
  float photon = lineGlow(sphereR - 0.088, 0.0075);
  float lens = lineGlow(sphereR - 0.108, 0.024);
  float corona = lineGlow(sphereR - 0.135, 0.050);

  // Polar jets with a bright spine and fine turbulent threads.
  float jetBend = 0.008 * sin(p.y * 9.0 - t * 0.65);
  float jetX = abs(p.x + jetBend);
  float jetFade = exp(-max(abs(p.y) - 0.095, 0.0) * 3.8)
                * smoothstep(0.075, 0.14, abs(p.y));
  float jet = exp(-jetX * 19.0) * jetFade;
  float jetCore = exp(-jetX * 58.0) * jetFade;
  float jetPulse = 0.38 + 0.62 * pow(0.5 + 0.5 * sin(p.y * 68.0 - t * 3.0 + fbm(p * 18.0) * 5.0), 5.0);
  float jetThreads = pow(0.5 + 0.5 * sin(p.y * 145.0 - t * 4.4 + fbm(p * 31.0) * 7.0), 14.0) * jet;
  float beam = exp(-pow(p.x / 0.013, 2.0)) * exp(-max(abs(p.y) - 0.10, 0.0) * 7.0)
             * smoothstep(0.08, 0.14, abs(p.y));

  // Engraved nebula contours around the disk.
  float n1 = fbm(p * 5.3 + vec2(t * 0.022, -t * 0.017));
  float n2 = fbm(p * 13.0 - vec2(t * 0.018, t * 0.012));
  float nebulaMask = smoothstep(0.43, 0.78, n1) * exp(-abs(p.y) * 1.45);
  float contour = pow(0.5 + 0.5 * sin((n1 - 0.5) * 45.0 + n2 * 5.0), 13.0);
  float filaments = pow(0.5 + 0.5 * sin((n2 - 0.5) * 68.0), 16.0) * nebulaMask;

  // Holding the pointer briefly feeds the disk and brightens the inner ring.
  float feed = uDown * exp(-pow((r - 0.27) / 0.17, 2.0))
             * (0.5 + 0.5 * sin(a * 5.0 - t * 2.0));
  float flare = (0.22 + uDown * 1.8) * feed;
  float grain = noise(vUv * uResolution * 0.72 + t * 0.15);

  // Sparse stars with subtle individual twinkle.
  vec2 cell = floor(vUv * vec2(190.0, 112.0));
  float h = hash21(cell);
  vec2 starLocal = fract(vUv * vec2(190.0, 112.0)) - 0.5;
  float stars = step(0.994, h) * exp(-dot(starLocal, starLocal) * 1350.0)
              * (0.48 + 0.52 * sin(t * 1.8 + h * 40.0));

  vec3 black = vec3(0.0015, 0.0020, 0.0040);
  vec3 crimson = vec3(0.43, 0.014, 0.052);
  vec3 redHot = vec3(0.95, 0.065, 0.105);
  vec3 silver = vec3(0.48, 0.57, 0.68);
  vec3 white = vec3(0.91, 0.95, 1.0);
  vec3 col = black;

  col += crimson * (disc * (0.24 + 0.34 * etched) + midGlow * 0.40);
  col += redHot * (disc * (fineEtch * 0.52 + streaks * 0.25 + hotStream * 0.12)
                 + outerRim * 0.28 + flare * 0.34);
  col += silver * (disc * (bands * 0.50 + etched * 0.22 + fineEtch * 0.18) + midGlow * 0.20);
  col += white * (innerGlow * 0.78 + photon * 1.38 + jetCore * jetPulse * 0.85 + beam * 0.26);
  col += vec3(0.65, 0.73, 0.84) * (corona * 0.34 + jetThreads * 0.46 + filaments * 0.15);
  col += vec3(0.24, 0.018, 0.055) * (nebulaMask * 0.42 + contour * nebulaMask * 0.14);
  col += white * stars;
  col += vec3(0.9, 0.20, 0.29) * flare * 0.22;

  // The horizon remains truly black; the thin photon ring defines the sphere.
  col = mix(col, black, horizon);
  col += white * photon * 0.18;
  col += vec3(0.025, 0.008, 0.014) * grain * 0.20;

  float vignette = smoothstep(1.25, 0.18, length(uv * vec2(0.82, 1.0)));
  col *= mix(0.58, 1.0, vignette);
  col *= uIntensity;
  float alpha = clamp(disc * 0.98 + photon + corona * 0.32 + jet * 0.72
                    + nebulaMask * 0.36 + stars * 0.9 + horizon, 0.0, 1.0);
  outColor = vec4(col, alpha);
}`;

function compileShader(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Unable to create WebGL shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) || "Shader compilation failed";
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

export default function EtchedAccretion({
  className = "",
  intensity = 1,
  interactive = false,
  children,
}: Props) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = host.current;
    if (!element) return;

    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText = "position:absolute;inset:0;display:block;width:100%;height:100%;";
    let gl: WebGL2RenderingContext | null = null;
    let program: WebGLProgram | null = null;
    let raf = 0;
    let start = 0;
    let lost = false;
    const pointer = { x: 0.5, y: 0.5, down: 0 };
    const target = { x: 0.5, y: 0.5 };
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    try {
      gl = canvas.getContext("webgl2", {
        alpha: true,
        antialias: true,
        premultipliedAlpha: false,
        powerPreference: "high-performance",
      });
      if (!gl) throw new Error("WebGL2 is not supported by this browser");
      const context = gl;

      const vertex = compileShader(context, context.VERTEX_SHADER, VERTEX);
      const fragment = compileShader(context, context.FRAGMENT_SHADER, FRAGMENT);
      const shaderProgram = context.createProgram();
      if (!shaderProgram) throw new Error("Unable to create WebGL program");
      program = shaderProgram;
      context.attachShader(shaderProgram, vertex);
      context.attachShader(shaderProgram, fragment);
      context.linkProgram(shaderProgram);
      context.deleteShader(vertex);
      context.deleteShader(fragment);
      if (!context.getProgramParameter(shaderProgram, context.LINK_STATUS)) {
        throw new Error(context.getProgramInfoLog(shaderProgram) || "WebGL program link failed");
      }

      context.useProgram(shaderProgram);
      const resolutionLoc = gl.getUniformLocation(program, "uResolution");
      const mouseLoc = gl.getUniformLocation(program, "uMouse");
      const timeLoc = gl.getUniformLocation(program, "uTime");
      const downLoc = gl.getUniformLocation(program, "uDown");
      const intensityLoc = gl.getUniformLocation(program, "uIntensity");

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.clearColor(0, 0, 0, 0);

      const resize = () => {
        if (!context || lost) return;
        const rect = element.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 1.65);
        const width = Math.max(1, Math.round(rect.width * dpr));
        const height = Math.max(1, Math.round(rect.height * dpr));
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        context.viewport(0, 0, width, height);
        context.useProgram(shaderProgram);
        context.uniform2f(resolutionLoc, width, height);
        context.uniform1f(intensityLoc, intensity);
      };

      const onMove = (event: PointerEvent) => {
        const rect = element.getBoundingClientRect();
        target.x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
        target.y = 1 - Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
      };
      const onDown = () => { pointer.down = 1; };
      const onUp = () => { pointer.down = 0; };
      const onLeave = () => { pointer.down = 0; };
      const onContextLost = (event: Event) => {
        event.preventDefault();
        lost = true;
        cancelAnimationFrame(raf);
      };
      const onContextRestored = () => {
        // A fresh page render is safer than continuing with invalid GPU handles.
        window.location.reload();
      };

      const observer = new ResizeObserver(resize);
      observer.observe(element);
      element.appendChild(canvas);
      resize();
      canvas.addEventListener("webglcontextlost", onContextLost);
      canvas.addEventListener("webglcontextrestored", onContextRestored);

      if (interactive) {
        element.addEventListener("pointermove", onMove);
        element.addEventListener("pointerdown", onDown);
        element.addEventListener("pointerleave", onLeave);
        window.addEventListener("pointerup", onUp);
      }

      const render = (now: number) => {
        if (!context || !shaderProgram || lost) return;
        if (!start) start = now;
        const dt = reducedMotion.matches ? 0 : Math.min((now - start) * 0.001, 120);
        pointer.x += (target.x - pointer.x) * 0.055;
        pointer.y += (target.y - pointer.y) * 0.055;
        context.useProgram(shaderProgram);
        context.uniform1f(timeLoc, dt);
        context.uniform2f(mouseLoc, interactive ? pointer.x : 0.5, interactive ? pointer.y : 0.5);
        context.uniform1f(downLoc, interactive ? pointer.down : 0);
        context.clear(context.COLOR_BUFFER_BIT);
        context.drawArrays(context.TRIANGLES, 0, 3);
        raf = requestAnimationFrame(render);
      };
      raf = requestAnimationFrame(render);

      return () => {
        cancelAnimationFrame(raf);
        observer.disconnect();
        if (interactive) {
          element.removeEventListener("pointermove", onMove);
          element.removeEventListener("pointerdown", onDown);
          element.removeEventListener("pointerleave", onLeave);
          window.removeEventListener("pointerup", onUp);
        }
        canvas.removeEventListener("webglcontextlost", onContextLost);
        canvas.removeEventListener("webglcontextrestored", onContextRestored);
        if (canvas.parentElement === element) element.removeChild(canvas);
        if (gl && program) gl.deleteProgram(program);
        gl?.getExtension("WEBGL_lose_context")?.loseContext();
      };
    } catch (error) {
      console.error("Etched Accretion could not initialize WebGL2:", error);
      if (canvas.parentElement === element) element.removeChild(canvas);
    }
  }, [intensity, interactive]);

  return (
    <div ref={host} className={`etched-accretion ${className}`} aria-label="Animated black hole and accretion disk">
      {children}
    </div>
  );
}

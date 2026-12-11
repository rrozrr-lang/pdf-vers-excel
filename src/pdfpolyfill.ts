type AnyRec = Record<string, any>;

function makeMatrixStub(): AnyRec {
  class DOMMatrixStub {
    a = 1; b = 0; c = 0; d = 1; e = 0; f = 0;
    constructor(init?: any) {
      if (Array.isArray(init) && init.length >= 6) {
        [this.a, this.b, this.c, this.d, this.e, this.f] = init;
      } else if (init && typeof init === "object") {
        Object.assign(this, init);
      }
    }
    translate(): DOMMatrixStub { return new DOMMatrixStub(); }
    scale(): DOMMatrixStub { return new DOMMatrixStub(); }
    rotate(): DOMMatrixStub { return new DOMMatrixStub(); }
    multiply(): DOMMatrixStub { return new DOMMatrixStub(); }
    preMultiply(): DOMMatrixStub { return new DOMMatrixStub(); }
    inverse(): DOMMatrixStub { return new DOMMatrixStub(); }
    flipX(): DOMMatrixStub { return new DOMMatrixStub(); }
    flipY(): DOMMatrixStub { return new DOMMatrixStub(); }
    skewX(): DOMMatrixStub { return new DOMMatrixStub(); }
    skewY(): DOMMatrixStub { return new DOMMatrixStub(); }
    translateSelf() { return this; }
    scaleSelf() { return this; }
    rotateSelf() { return this; }
    multiplySelf() { return this; }
    preMultiplySelf() { return this; }
    invertSelf() { return this; }
    skewXSelf() { return this; }
    skewYSelf() { return this; }
    setMatrixValue() { return this; }
    transformPoint(): AnyRec { return { x: 0, y: 0, z: 0, w: 1 }; }
    toFloat32Array(): Float32Array { return new Float32Array([this.a, this.b, this.c, this.d, this.e, this.f]); }
    toFloat64Array(): Float64Array { return new Float64Array([this.a, this.b, this.c, this.d, this.e, this.f]); }
    static get is2D() { return true; }
  }
  return DOMMatrixStub as unknown as AnyRec;
}

const g = globalThis as AnyRec;
if (typeof g.DOMMatrix === "undefined") g.DOMMatrix = makeMatrixStub();
if (typeof g.Path2D === "undefined") {
  g.Path2D = class Path2DStub {
    addPath() {}
    closePath() {}
    moveTo() {}
    lineTo() {}
    bezierCurveTo() {}
    quadraticCurveTo() {}
    arc() {}
    arcTo() {}
    ellipse() {}
    rect() {}
  };
}
if (typeof g.ImageData === "undefined") {
  g.ImageData = class ImageDataStub {
    width: number;
    height: number;
    data: Uint8ClampedArray;
    constructor(data: any, width: number, height?: number) {
      this.data = data instanceof Uint8ClampedArray ? data : new Uint8ClampedArray(width * (height ?? 1) * 4);
      this.width = width;
      this.height = height ?? Math.floor(this.data.length / 4 / width);
    }
  };
}

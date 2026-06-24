/* ============================================================
 * Lucky Draw — 静态抽奖页面
 *
 * 配置区（在这里改奖品 / 概率 / 抽取次数）：
 * ============================================================ */

// 4 宫格固定不动，2 种奖品各占 2 格。
// 配置奖品时只列"实物"，下方代码会自动展开为 4 个扇形条目。
const PRIZE_ITEMS = [
    {
        id: 'vegetable',
        name: '新鲜蔬菜礼盒',
        img: 'img/prize-vegetable.jpg',
        color: '#2d8a4e',
    },
    {
        id: 'fan',
        name: '冰敷风扇',
        img: 'img/prize-fan.jpg',
        color: '#4a90e2',
    },
];

// 每种实物在转盘上占 2 格，概率各 50% 走"按实物抽 → 随机挑一格"的方式
const PRIZES = PRIZE_ITEMS.flatMap((p) => [
    {...p, id: p.id + '-a', chance: 50},
    {...p, id: p.id + '-b', chance: 50},
]);

// 一轮抽奖的次数（点击按钮后转动几次）
const DRAW_COUNT_PER_CLICK = 1;

// 每天 0 点解锁：把"今天抽过"的日期存到 localStorage，
// 第二天 0 点（按本机时间）自动可以重抽。
const STORAGE_KEY = 'lucky-draw:drawn-date';

// 按钮 / 提示文案
const DRAWN_BTN_LABEL = '已抽过';
const READY_HINT_TEXT = '点击按钮，转动转盘';
const SPINNING_HINT_TEXT = '转盘转动中…';

/** 返回今天的日期字符串（按本机时区），格式 "YYYY-M-D" */
function getTodayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/** 今天是否已经抽过 */
function hasDrawnToday() {
    try {
        return localStorage.getItem(STORAGE_KEY) === getTodayKey();
    } catch (e) {
        return false;
    }
}

// 转盘旋转时长（毫秒），必须和 CSS 的 transition 一致
const SPIN_DURATION_MS = 5000;

// 尊重用户的"减少动画"偏好：直接把旋转时长压到接近 0
const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const EFFECTIVE_SPIN_MS = REDUCED_MOTION ? 50 : SPIN_DURATION_MS;

// 旋转额外圈数（视觉上转得久一点有感觉）
const SPIN_EXTRA_TURNS = 6;


// ============================================================
//  工具函数
// ============================================================

/**
 * 按概率抽一个奖品
 * 假设 PRIZES 里的 chance 加总 = 100
 */
function pickPrizeByWeight() {
    const total = PRIZES.reduce((s, p) => s + p.chance, 0);
    let r = Math.random() * total;
    for (const p of PRIZES) {
        if ((r -= p.chance) < 0) return p;
    }
    return PRIZES[PRIZES.length - 1];
}

/**
 * 计算目标扇形的角度
 * @param {number} index     - 奖品在 PRIZES 里的下标
 * @returns {number}         - 转盘需要旋转到的角度（度）
 *
 * 指针固定在正上方（12 点钟方向）。
 * 每个扇形从顶部按顺时针展开，第 i 个扇形中心角为 i*seg + seg/2。
 * 为了让指针最终指到扇形中心，需要把那个扇形转到 12 点钟位置。
 */
function getTargetAngle(index, segAngle) {
    const segmentCenter = index * segAngle + segAngle / 2;
    // 当前扇形在 angleDeg 位置，指针在 0°，所以转盘需要旋转 -segmentCenter + 多圈
    return -(segmentCenter) + 360 * SPIN_EXTRA_TURNS;
}

/**
 * 把角度归一化到 [0, 360)
 */
function normalizeDeg(deg) {
    return ((deg % 360) + 360) % 360;
}


// ============================================================
//  渲染：转盘扇形 + 灯泡 + 奖品列表
// ============================================================

const SVG_NS = 'http://www.w3.org/2000/svg';
const CX = 200;        // 圆心 x
const CY = 200;        // 圆心 y
const R_OUTER = 180;   // 扇形外半径
const R_IMG = 110;     // 奖品图片中心半径
const R_NAME = 160;    // 奖品名半径
const R_DOT = 192;     // 灯泡半径
const IMG_SIZE = 84;   // 奖品图片边长（方形裁剪）

function polar(angleDeg, radius) {
    const rad = (angleDeg - 90) * Math.PI / 180; // -90 让 0° 指向正上方
    return {x: CX + radius * Math.cos(rad), y: CY + radius * Math.sin(rad)};
}

function buildSegments(svgGroup) {
    const segAngle = 360 / PRIZES.length;

    PRIZES.forEach((prize, i) => {
        const startAngle = i * segAngle;
        const endAngle = (i + 1) * segAngle;

        const start = polar(startAngle, R_OUTER);
        const end = polar(endAngle, R_OUTER);
        const largeArc = segAngle > 180 ? 1 : 0;

        // 扇形路径
        const path = document.createElementNS(SVG_NS, 'path');
        path.setAttribute('d',
            `M ${CX} ${CY} L ${start.x} ${start.y} ` +
            `A ${R_OUTER} ${R_OUTER} 0 ${largeArc} 1 ${end.x} ${end.y} Z`);
        path.setAttribute('fill', prize.color);
        path.setAttribute('stroke', '#fff');
        path.setAttribute('stroke-width', '2');
        svgGroup.appendChild(path);

        // 渐变叠加，提升质感
        const overlay = document.createElementNS(SVG_NS, 'path');
        overlay.setAttribute('d',
            `M ${CX} ${CY} L ${start.x} ${start.y} ` +
            `A ${R_OUTER} ${R_OUTER} 0 ${largeArc} 1 ${end.x} ${end.y} Z`);
        overlay.setAttribute('fill', 'url(#segFade' + i + ')');
        overlay.setAttribute('pointer-events', 'none');
        overlay.setAttribute('opacity', '0.35');
        svgGroup.appendChild(overlay);

        // 渐变定义
        const defsId = 'segFade' + i;
        if (!document.getElementById(defsId)) {
            const grad = document.createElementNS(SVG_NS, 'radialGradient');
            grad.setAttribute('id', defsId);
            grad.setAttribute('cx', '50%');
            grad.setAttribute('cy', '50%');
            grad.setAttribute('r', '70%');
            const stop1 = document.createElementNS(SVG_NS, 'stop');
            stop1.setAttribute('offset', '0%');
            stop1.setAttribute('stop-color', '#fff');
            stop1.setAttribute('stop-opacity', '0.5');
            const stop2 = document.createElementNS(SVG_NS, 'stop');
            stop2.setAttribute('offset', '100%');
            stop2.setAttribute('stop-color', '#000');
            stop2.setAttribute('stop-opacity', '0');
            grad.appendChild(stop1);
            grad.appendChild(stop2);
            document.querySelector('svg defs').appendChild(grad);
        }

        // 扇形内的奖品图片
        const labelAngle = startAngle + segAngle / 2;
        const imgPos = polar(labelAngle, R_IMG);
        const img = document.createElementNS(SVG_NS, 'image');
        img.setAttribute('href', prize.img);
        img.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', prize.img);
        img.setAttribute('x', imgPos.x - IMG_SIZE / 2);
        img.setAttribute('y', imgPos.y - IMG_SIZE / 2);
        img.setAttribute('width', IMG_SIZE);
        img.setAttribute('height', IMG_SIZE);
        img.setAttribute('class', 'prize-img');
        img.setAttribute('preserveAspectRatio', 'xMidYMid slice');
        svgGroup.appendChild(img);

        // 扇形内的奖品名
        const namePos = polar(labelAngle, R_NAME);
        const name = document.createElementNS(SVG_NS, 'text');
        name.setAttribute('x', namePos.x);
        name.setAttribute('y', namePos.y);
        name.setAttribute('text-anchor', 'middle');
        name.setAttribute('dominant-baseline', 'central');
        name.setAttribute('class', 'prize-label prize-label--name');
        name.setAttribute('font-size', '15');
        name.textContent = prize.name;
        svgGroup.appendChild(name);
    });
}

function buildLights(svgGroup) {
    const N = 16;
    for (let i = 0; i < N; i++) {
        const a = (360 / N) * i;
        const pos = polar(a, R_DOT);
        const c = document.createElementNS(SVG_NS, 'circle');
        c.setAttribute('cx', pos.x);
        c.setAttribute('cy', pos.y);
        c.setAttribute('r', '4');
        c.setAttribute('class', 'light-dot');
        svgGroup.appendChild(c);
    }
}

function renderPrizeList() {
    const ul = document.getElementById('prizeList');
    ul.innerHTML = '';
    PRIZES.forEach((p) => {
        const li = document.createElement('li');
        li.className = 'prizes__item';
        li.innerHTML = `
      <span class="prizes__dot" style="background:${p.color};color:${p.color}"></span>
      <img class="prizes__thumb" src="${p.img}" alt="${p.name}">
      <span class="prizes__name">${p.name}</span>
      <span class="prizes__chance">${p.chance}%</span>
    `;
        ul.appendChild(li);
    });
}


// ============================================================
//  抽奖主流程
// ============================================================

const wheel = document.getElementById('wheel');
const wheelSegments = document.getElementById('wheelSegments');
const drawBtn = document.getElementById('drawBtn');
const drawBtnLabel = document.getElementById('drawBtnLabel');
const statusHint = document.getElementById('statusHint');
const modal = document.getElementById('modal');

let currentAngle = 0;   // 转盘累计已转过的角度
let spinning = false;

/** 把按钮置为"已抽过"的不可点状态。
 *  hint 文字留空——按设计，抽过之后页面没有任何"X 小时后可重抽"之类的提示。 */
function markAsDrawn() {
    drawBtn.disabled = true;
    drawBtnLabel.textContent = DRAWN_BTN_LABEL;
    statusHint.textContent = '';
}

// 注意：之前为了让图片"保持正向"加过反向 transform，但那违背了转盘抽奖的核心体验
// ——图片必须跟着扇形一起转。现在不做任何反向处理，图片 + 文字天然跟着 #wheelSegments 旋转。

function spin() {
    if (spinning) return;
    if (hasDrawnToday()) {
        // 今天已抽过，刷新一次按钮状态后退出
        markAsDrawn();
        return;
    }
    spinning = true;
    drawBtn.disabled = true;       // 立刻锁死按钮
    statusHint.textContent = SPINNING_HINT_TEXT;

    const segAngle = 360 / PRIZES.length;
    const prize = pickPrizeByWeight();
    const prizeIndex = PRIZES.findIndex((p) => p.id === prize.id);
    const targetRotation = getTargetAngle(prizeIndex, segAngle);

    // 累加上一次角度 + 新目标角度，避免回退
    const baseAngle = currentAngle;
    // 把 baseAngle 取整到最近的整圈，再加 targetRotation
    const nextBase = Math.ceil(baseAngle / 360) * 360;
    currentAngle = nextBase + targetRotation;

    wheelSegments.setAttribute('transform', `rotate(${currentAngle} 200 200)`);
    // 图片 + 文字自然跟着 #wheelSegments 一起旋转
    wheel.classList.add('is-spinning');

    window.setTimeout(() => {
        spinning = false;
        wheel.classList.remove('is-spinning');
        statusHint.textContent = `本次抽到：${prize.name}`;
        // 把今天的日期写进 localStorage，明天 0 点（按本机时间）后自动过期
        try {
            localStorage.setItem(STORAGE_KEY, getTodayKey());
        } catch (e) { /* 隐私模式 */
        }
        markAsDrawn();
        showResult(prize);
    }, EFFECTIVE_SPIN_MS);
}


// ============================================================
//  结果弹窗
// ============================================================

const modalIcon = document.getElementById('modalIcon');
const modalTitle = document.getElementById('modalTitle');
const modalDesc = document.getElementById('modalDesc');

function showResult(prize) {
    const isWin = prize.id !== 'thanks';
    if (isWin) {
        // 中奖：用奖品大图替换 emoji
        modalIcon.innerHTML = `<img class="modal__prize-img" src="${prize.img}" alt="${prize.name}">`;
    } else {
        modalIcon.textContent = '💫';
    }
    modalTitle.textContent = isWin ? '恭喜中奖 🎉' : '谢谢参与';
    modalDesc.innerHTML = isWin
        ? `你抽到了 <strong>${prize.name}</strong><br>请联系工作人员领取`
        : `这次没中奖，下次运气更好`;
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
}

function hideResult() {
    modal.hidden = true;
    document.body.style.overflow = '';
}

modal.addEventListener('click', (e) => {
    if (e.target.hasAttribute('data-close')) hideResult();
});

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) hideResult();
});


// ============================================================
//  初始化
// ============================================================

function init() {
    buildSegments(document.getElementById('wheelSegments'));
    buildLights(document.getElementById('wheelLights'));
    renderPrizeList();
    drawBtn.addEventListener('click', spin);

    // 启动时检查：今天是否已经抽过
    if (hasDrawnToday()) {
        markAsDrawn();
    } else {
        statusHint.textContent = READY_HINT_TEXT;
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
"use strict";

const choices = [
  { id: "orb", name: "玻璃球体", note: "半透明球体、星点环和斜向光带" },
  { id: "orbit", name: "星轨", note: "以星点环为主，呼应字标" },
  { id: "aurora", name: "流光", note: "多层光带缓缓流过" },
  { id: "road", name: "疾驰", note: "向地平线汇聚的透视线和速度光线" },
  { id: "network", name: "数据网络", note: "节点与连线，对应数据归集" },
  { id: "ridge", name: "山脊线", note: "层叠起伏的曲线" }
];
let current = "orb";
try { current = localStorage.getItem("tdm-bg") || "orb"; } catch {
  // 本地存储不可用时使用默认背景
}

const grid = document.getElementById("picker-grid");
for (const choice of choices) {
  const item = document.createElement("li");
  item.innerHTML = '<a class="picker-card" href="login.html?bg=' + choice.id + '">'
    + '<span class="picker-preview"><canvas aria-hidden="true"></canvas><span class="picker-sample" aria-hidden="true"></span></span>'
    + '<span class="picker-name">' + choice.name + (choice.id === current ? ' <span class="picker-current">当前</span>' : "")
    + '</span><span class="picker-note">' + choice.note + "</span></a>";
  grid.append(item);
  const card = item.firstElementChild;
  const canvas = card.querySelector("canvas");
  const scene = createScene(canvas, choice.id);
  scene.resize();
  new ResizeObserver(scene.resize).observe(canvas);
  card.addEventListener("pointerenter", scene.play);
  card.addEventListener("focus", scene.play);
}

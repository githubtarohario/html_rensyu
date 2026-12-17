// 入力されたHTMLが問題の正解条件を満たしているかを判定する。
// 判定は問題IDごとのルール（VALIDATORS）で行い、code文字列をDOMParserで解析したDocumentを受け取る。
// problems.jsに新しい問題を増やしたときは、ここにもルールを追加する。

function textOf(el) {
  return el.textContent.trim();
}

function hasTextEqual(doc, selector, expected) {
  return Array.prototype.some.call(doc.querySelectorAll(selector), function (el) {
    return textOf(el) === expected;
  });
}

// <p>の子ノードを<br>で区切ったとき、トリムして空文字でない区間が2つ以上あるか
function hasTwoOrMoreLineSegments(p) {
  let segments = [];
  let current = "";
  Array.prototype.forEach.call(p.childNodes, function (node) {
    if (node.nodeName === "BR") {
      segments.push(current);
      current = "";
    } else {
      current += node.textContent;
    }
  });
  segments.push(current);

  const nonEmpty = segments.filter(function (s) {
    return s.trim() !== "";
  });
  return nonEmpty.length >= 2;
}

const VALIDATORS = {
  "h1-basic": function (doc) {
    return hasTextEqual(doc, "h1", "こんにちは");
  },

  "h-levels": function (doc) {
    return (
      hasTextEqual(doc, "h1", "サイトタイトル") &&
      hasTextEqual(doc, "h2", "セクション見出し") &&
      hasTextEqual(doc, "h3", "小見出し")
    );
  },

  "h-all": function (doc) {
    for (let n = 1; n <= 6; n++) {
      if (!hasTextEqual(doc, "h" + n, "見出し" + n)) {
        return false;
      }
    }
    return true;
  },

  "p-basic": function (doc) {
    return Array.prototype.some.call(doc.querySelectorAll("p"), function (p) {
      return textOf(p) !== "";
    });
  },

  "p-multiple": function (doc) {
    const count = Array.prototype.filter.call(doc.querySelectorAll("p"), function (p) {
      return textOf(p) !== "";
    }).length;
    return count >= 2;
  },

  "br-basic": function (doc) {
    return Array.prototype.some.call(doc.querySelectorAll("p"), function (p) {
      return p.querySelector("br") !== null && hasTwoOrMoreLineSegments(p);
    });
  },

  "a-basic": function (doc) {
    return Array.prototype.some.call(doc.querySelectorAll("a"), function (a) {
      return a.getAttribute("href") !== null && a.getAttribute("href") !== "" && textOf(a) !== "";
    });
  },

  "img-basic": function (doc) {
    return Array.prototype.some.call(doc.querySelectorAll("img"), function (img) {
      const src = img.getAttribute("src");
      const alt = img.getAttribute("alt");
      return src !== null && src !== "" && alt !== null && alt !== "";
    });
  },

  "a-img-combo": function (doc) {
    return Array.prototype.some.call(doc.querySelectorAll("a"), function (a) {
      const href = a.getAttribute("href");
      if (href === null || href === "") {
        return false;
      }
      return Array.prototype.some.call(a.querySelectorAll("img"), function (img) {
        const src = img.getAttribute("src");
        return src !== null && src !== "";
      });
    });
  },

  "table-basic": function (doc) {
    return Array.prototype.some.call(doc.querySelectorAll("table"), function (table) {
      return Array.prototype.some.call(table.querySelectorAll("tr"), function (tr) {
        return tr.querySelectorAll("td").length >= 2;
      });
    });
  },

  "table-multi-row": function (doc) {
    return Array.prototype.some.call(doc.querySelectorAll("table"), function (table) {
      const rows = Array.prototype.filter.call(table.querySelectorAll("tr"), function (tr) {
        return tr.querySelectorAll("td").length >= 2;
      });
      return rows.length >= 2;
    });
  },
};

// JavaScriptの問題は<script>を実際に実行しないと結果を判定できないため、
// 非表示のiframeにsrcdocとして読み込み、動いた後のDOMを調べる。
function runInSandbox(code) {
  return new Promise(function (resolve) {
    const iframe = document.createElement("iframe");
    iframe.style.display = "none";
    iframe.srcdoc = code;
    iframe.addEventListener(
      "load",
      function () {
        resolve(iframe);
      },
      { once: true }
    );
    document.body.appendChild(iframe);
  });
}

const JS_VALIDATORS = {
  "js-variable-basic": function (doc) {
    const el = doc.getElementById("output");
    return el !== null && textOf(el) === "こんにちは";
  },

  "js-if-basic": function (doc) {
    const el = doc.getElementById("output");
    return el !== null && textOf(el) === "OK";
  },

  "js-for-basic": function (doc) {
    const el = doc.getElementById("output");
    return el !== null && textOf(el) === "12345";
  },

  "js-function-basic": function (doc) {
    const el = doc.getElementById("output");
    return el !== null && textOf(el) === "7";
  },

  "js-array-basic": function (doc) {
    const el = doc.getElementById("output");
    if (el === null) return false;
    const parts = textOf(el)
      .split(",")
      .map(function (s) {
        return s.trim();
      });
    return (
      parts.length === 3 &&
      parts.every(function (s) {
        return s !== "";
      })
    );
  },

  "js-event-basic": function (doc) {
    const btn = doc.getElementById("btn");
    if (btn === null) return false;
    btn.click();
    const el = doc.getElementById("output");
    return el !== null && textOf(el) === "クリックされました";
  },

  "js-dom-create-basic": function (doc) {
    const list = doc.getElementById("list");
    if (list === null) return false;
    return Array.prototype.some.call(list.querySelectorAll("li"), function (li) {
      return textOf(li) === "追加した項目";
    });
  },
};

async function checkAnswer(problemId, code) {
  if (Object.prototype.hasOwnProperty.call(VALIDATORS, problemId)) {
    const doc = new DOMParser().parseFromString(code, "text/html");
    return VALIDATORS[problemId](doc) === true;
  }

  if (Object.prototype.hasOwnProperty.call(JS_VALIDATORS, problemId)) {
    const iframe = await runInSandbox(code);
    try {
      return JS_VALIDATORS[problemId](iframe.contentDocument) === true;
    } finally {
      iframe.remove();
    }
  }

  return false;
}

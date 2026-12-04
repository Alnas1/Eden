/* 由 _vne_test\vne2eden.py 从 VNE 编辑器导出转换生成，勿手改；改剧情请回编辑器。 */
window.EDEN_DATA = {
  "version": 4,
  "start": "fall_1",
  "worlds": {
    "舰内": {
      "rate": [
        1,
        1
      ],
      "phases": {
        "常态": [
          30,
          30
        ]
      },
      "img": "space.jpg",
      "label": "舰内",
      "theme": {},
      "radio": []
    },
    "脐带": {
      "rate": [
        0.9,
        1.4
      ],
      "phases": {
        "起始": [
          6,
          14
        ],
        "繁荣": [
          30,
          80
        ],
        "衰败": [
          8,
          20
        ]
      },
      "img": "umbilical.jpg",
      "label": "脐带",
      "cookie": true,
      "radio": [],
      "theme": {
        "--bg": "#e8d7da",
        "--shell": "#f5eaec",
        "--card": "#ecdde0",
        "--chip": "#f0e2e5",
        "--chip-press": "#e2cdd2",
        "--text": "#331c22",
        "--dim": "#8a616c",
        "--line": "#d3b3bb",
        "--accent": "#a63a52"
      }
    },
    "/dev/zero": {
      "rate": [
        0.9,
        1.4
      ],
      "phases": {
        "起始": [
          6,
          14
        ],
        "繁荣": [
          30,
          80
        ],
        "衰败": [
          8,
          20
        ]
      },
      "img": "greenhouse.jpg",
      "label": "/dev/zero",
      "radio": [],
      "theme": {
        "--bg": "#dde5da",
        "--shell": "#eff3ec",
        "--card": "#e2e9de",
        "--chip": "#e9efe5",
        "--chip-press": "#d6dfd0",
        "--text": "#1f2b1d",
        "--dim": "#64755e",
        "--line": "#bcc9b5",
        "--accent": "#4f7a45"
      }
    }
  },
  "nodes": {
    "fall_1": {
      "text": [
        "*灰：【正在分配你的临时躯体……】",
        "*灰：【Cookie已烘焙完毕。你今日是：半块全麦吐司。】"
      ],
      "enter": "脐带",
      "next": "fall_2"
    },
    "fall_2": {
      "text": [
        "眼前是暗红色的血肉走廊，脚下是湿润的薄膜，半透明的白色的幽灵走走停停，地面上悬浮着白色的玫瑰花。可见的远方、柔软红光亮起的地方，有一把长椅。"
      ],
      "next": "fall_3"
    },
    "fall_3": {
      "text": [
        "*灰：要怎么做？"
      ],
      "choices": [
        {
          "t": "检查自己",
          "to": "gs2ln5c1ty3g"
        },
        {
          "t": "观察幽灵们",
          "to": "cp5s76pej1ds"
        },
        {
          "t": "检查地上的玫瑰花",
          "to": "2g6d442kuouf"
        },
        {
          "t": "走向长椅",
          "to": "znv62u7bwoio"
        }
      ]
    },
    "gs2ln5c1ty3g": {
      "text": [
        "你是一只幽灵。如假包换……"
      ],
      "world": "舰内"
    },
    "cp5s76pej1ds": {
      "text": [
        "幽灵享有无视物理规律的权力，但它们似乎被另外的法则限制住了，只能刻板地执行动作程序。你观察了一会儿，确实除了头顶的id看不出任何名堂，只能说都是食物。它们的头顶上偶尔会冒气泡。"
      ],
      "world": "舰内"
    },
    "2g6d442kuouf": {
      "text": [
        "地上的玫瑰花属新鲜采摘，你捡起的附有电子标签，写着【空心琉璃的所有物】。"
      ],
      "world": "舰内"
    },
    "znv62u7bwoio": {
      "text": [
        "长椅上有两个幽灵，嬉戏打闹，一边说着“你快去死啊www”，另一边说着“你才快点去啦”这种没用的垃圾话。"
      ],
      "world": "舰内",
      "choices": [
        {
          "t": "查看长椅",
          "to": "v45x33gd7x15"
        },
        {
          "t": "尝试与幽灵对话",
          "to": "f6lakatbwvmu_1"
        }
      ]
    },
    "v45x33gd7x15": {
      "text": [
        "长椅铁制，在潮湿的环境下显出锈迹斑斑。椅背上刻着各种语言的“妈妈”。"
      ],
      "world": "舰内",
      "next": "znv62u7bwoio"
    },
    "f6lakatbwvmu_1": {
      "text": [
        "从椅子那条路进去，肯定就能死掉吧。"
      ],
      "speaker": "幽灵A",
      "world": "舰内",
      "next": "f6lakatbwvmu_2"
    },
    "f6lakatbwvmu_2": {
      "text": [
        "早就有人走过了，这个地方是循环的，不管怎么样又会回来长椅这边，浪费时间……",
        "哟，新来的？有什么事吗？"
      ],
      "speaker": "幽灵B",
      "next": "f6lakatbwvmu_3"
    },
    "f6lakatbwvmu_3": {
      "text": [
        "好累，我想先下线了。"
      ],
      "speaker": "幽灵A",
      "next": "f6lakatbwvmu_4"
    },
    "f6lakatbwvmu_4": {
      "text": [
        "你下啊。"
      ],
      "speaker": "幽灵B",
      "next": "f6lakatbwvmu_5"
    },
    "f6lakatbwvmu_5": {
      "text": [
        "让它先说完吧。"
      ],
      "speaker": "幽灵A",
      "next": "f6lakatbwvmu_6"
    },
    "f6lakatbwvmu_6": {
      "text": [
        "*灰：幽灵注意到了你。"
      ]
    }
  },
  "items": {}
};

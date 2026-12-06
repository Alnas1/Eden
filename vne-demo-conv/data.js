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
          "to": "znv62u7bwoio",
          "need": "!已走_自己 & !已与幽灵搭话 | !已走_幽灵 & !已与幽灵搭话 | !已走_玫瑰 & !已与幽灵搭话 | !已走_长椅 & !已与幽灵搭话"
        },
        {
          "t": "走向长椅",
          "to": "l4dvusc72i4r",
          "need": "!已走_自己 & 已与幽灵搭话 | !已走_幽灵 & 已与幽灵搭话 | !已走_玫瑰 & 已与幽灵搭话 | !已走_长椅 & 已与幽灵搭话"
        },
        {
          "t": "长椅上有什么东西",
          "to": "0dbgeegfpy8w",
          "need": "已走_自己 & 已走_幽灵 & 已走_玫瑰 & 已走_长椅"
        }
      ]
    },
    "gs2ln5c1ty3g": {
      "text": [
        "你是一只幽灵。如假包换……"
      ],
      "next": "mcsl354jbsvh",
      "flags": {
        "已走_自己": 1
      }
    },
    "cp5s76pej1ds": {
      "text": [
        "幽灵享有无视物理规律的权力，但它们似乎被另外的法则限制住了，只能刻板地执行动作程序。你观察了一会儿，确实除了头顶的id看不出任何名堂，只能说都是食物。它们的头顶上偶尔会冒气泡。"
      ],
      "choices": [
        {
          "t": "尝试搭话",
          "to": "01xut0mio0fw"
        },
        {
          "t": "查看气泡",
          "to": "7dhwblcoq967_1"
        }
      ],
      "flags": {
        "已走_幽灵": 1
      }
    },
    "2g6d442kuouf": {
      "text": [
        "地上的玫瑰花属新鲜采摘，你捡起的附有电子标签，写着【无主的白玫瑰】。"
      ],
      "choices": [
        {
          "t": "拿走",
          "to": "pfnv7q4403a5_1"
        },
        {
          "t": "什么都不做",
          "to": "mcsl354jbsvh"
        }
      ],
      "flags": {
        "已走_玫瑰": 1
      }
    },
    "znv62u7bwoio": {
      "text": [
        "长椅上有两个幽灵在互相吐泡泡。"
      ],
      "choices": [
        {
          "t": "查看长椅",
          "to": "v45x33gd7x15"
        },
        {
          "t": "尝试与幽灵对话",
          "to": "f6lakatbwvmu_1"
        }
      ],
      "flags": {
        "已走_长椅": 1
      }
    },
    "l4dvusc72i4r": {
      "text": [
        "长椅是空的。"
      ],
      "choices": [
        {
          "t": "回到走廊",
          "to": "mcsl354jbsvh"
        }
      ],
      "flags": {
        "已走_长椅": 1
      }
    },
    "0dbgeegfpy8w": {
      "text": [
        "一把脐带剪搁在长椅上。"
      ],
      "choices": [
        {
          "t": "拿走脐带剪",
          "to": "l50fdbkjyeor"
        }
      ]
    },
    "mcsl354jbsvh": {
      "text": [
        "你回到了走廊。走廊湿润而温暖。幽灵们来来去去。"
      ],
      "choices": [
        {
          "t": "长椅上有什么东西",
          "to": "0dbgeegfpy8w",
          "need": "已走_自己 & 已走_幽灵 & 已走_玫瑰 & 已走_长椅"
        },
        {
          "t": "走向长椅",
          "to": "znv62u7bwoio",
          "need": "!已走_自己 & !已与幽灵搭话 | !已走_幽灵 & !已与幽灵搭话 | !已走_玫瑰 & !已与幽灵搭话 | !已走_长椅 & !已与幽灵搭话"
        },
        {
          "t": "走向长椅",
          "to": "l4dvusc72i4r",
          "need": "!已走_自己 & 已与幽灵搭话 | !已走_幽灵 & 已与幽灵搭话 | !已走_玫瑰 & 已与幽灵搭话 | !已走_长椅 & 已与幽灵搭话"
        },
        {
          "t": "检查地上的玫瑰花",
          "to": "2g6d442kuouf"
        },
        {
          "t": "观察幽灵们",
          "to": "cp5s76pej1ds"
        },
        {
          "t": "检查自己",
          "to": "gs2ln5c1ty3g"
        }
      ]
    },
    "01xut0mio0fw": {
      "text": [
        "你似乎只能通过冒泡来表达自己的意思。其他的对话气泡成簇浮现，没人理睬你。"
      ],
      "next": "mcsl354jbsvh"
    },
    "7dhwblcoq967_1": {
      "text": [
        "*灰：频率十分迅速的上浮气泡们。"
      ],
      "next": "7dhwblcoq967_2"
    },
    "7dhwblcoq967_2": {
      "text": [
        "为什么……剪开……",
        "在……zero……",
        "卫…不行……"
      ],
      "next": "mcsl354jbsvh"
    },
    "pfnv7q4403a5_1": {
      "text": [
        "*灰：那不是你的东西。请去寻找自己的玫瑰。"
      ],
      "next": "pfnv7q4403a5_2"
    },
    "pfnv7q4403a5_2": {
      "text": [
        "无主的玫瑰这么说。"
      ],
      "choices": [
        {
          "t": "收回手",
          "to": "mcsl354jbsvh"
        }
      ]
    },
    "v45x33gd7x15": {
      "text": [
        "长椅铁制，在潮湿的环境下显出锈迹斑斑。椅背上刻着各种语言的“妈妈”。"
      ],
      "next": "znv62u7bwoio"
    },
    "f6lakatbwvmu_1": {
      "text": [
        "跳进黑洞，说不定就能死掉吧。"
      ],
      "speaker": "幽灵A",
      "next": "f6lakatbwvmu_2"
    },
    "f6lakatbwvmu_2": {
      "text": [
        "你说哪个黑洞？null那个吗？你不会真信了吧，哪有那么又性价比的死法。",
        "咱们聊天室就这么点大，循环的，不管怎么样又会回来长椅这边，浪费时间……"
      ],
      "speaker": "幽灵B",
      "next": "f6lakatbwvmu_3"
    },
    "f6lakatbwvmu_3": {
      "text": [
        "*灰：幽灵注意到了你。"
      ],
      "next": "f6lakatbwvmu_4"
    },
    "f6lakatbwvmu_4": {
      "text": [
        "哟，有什么事吗？"
      ],
      "speaker": "幽灵B",
      "next": "f6lakatbwvmu_5"
    },
    "f6lakatbwvmu_5": {
      "text": [
        "好累，我想先下线了。"
      ],
      "speaker": "幽灵A",
      "next": "f6lakatbwvmu_6"
    },
    "f6lakatbwvmu_6": {
      "text": [
        "你下啊。"
      ],
      "speaker": "幽灵B",
      "next": "f6lakatbwvmu_7"
    },
    "f6lakatbwvmu_7": {
      "text": [
        "让它先说完吧。"
      ],
      "speaker": "幽灵A",
      "choices": [
        {
          "t": "这里是哪里？",
          "to": "od727inweixj"
        }
      ]
    },
    "l50fdbkjyeor": {
      "text": [
        "要剪开吗？"
      ],
      "choices": [
        {
          "t": "剪开",
          "to": "zero_1"
        }
      ],
      "gain": [
        "脐带剪"
      ]
    },
    "od727inweixj": {
      "text": [
        "聊天室。一群爱好者的网络聚集地。"
      ],
      "speaker": "幽灵A",
      "choices": [
        {
          "t": "什么爱好者？",
          "to": "vqxf12fyop0u_1"
        },
        {
          "t": "网络是什么意思？",
          "to": "6jlfm4wy16yf_1"
        }
      ]
    },
    "zero_1": {
      "text": [
        "你把手贴到虚线上。一种冰凉的触感顺着指缝滑出来——脐带剪真的在，就长在你的身体里。",
        "肉壁无声地分开。整张地图的光，忽然灭了。",
        "你在坠落。风从所有方向同时吹过来。"
      ],
      "world": "/dev/zero",
      "next": "zero_2"
    },
    "zero_2": {
      "text": [
        "*灰：【……咚。】"
      ],
      "next": "zero_3"
    },
    "zero_3": {
      "text": [
        "落地时，掌心按到了湿润的土。头顶是巨大的玻璃穹顶，四周是苍白的花田——/dev/zero。",
        "温室安静得能听见根须喝水。玻璃穹顶外什么也没有，不是黑，是空。"
      ],
      "next": "zero_4"
    },
    "zero_4": {
      "text": [
        "*灰：【温室上方悬着一个名称：/dev/zero】"
      ],
      "choices": [
        {
          "t": "观察园丁",
          "to": "gardener_1"
        }
      ]
    },
    "vqxf12fyop0u_1": {
      "text": [
        "*灰：虽然幽灵没有肢体语言和表情，但你从打字速率判断对方犹疑了。"
      ],
      "next": "vqxf12fyop0u_2"
    },
    "vqxf12fyop0u_2": {
      "text": [
        "你不知道这里是干什么的，那你是怎么进来的？"
      ],
      "speaker": "幽灵A",
      "next": "vqxf12fyop0u_3"
    },
    "vqxf12fyop0u_3": {
      "text": [
        "嘿，朋友，你多大年纪了？这里不是小孩的游乐园。哦好像也是。哈哈。"
      ],
      "speaker": "幽灵B",
      "choices": [
        {
          "t": "网络是什么意思？",
          "to": "5thp9j5mgojl_1"
        }
      ]
    },
    "6jlfm4wy16yf_1": {
      "text": [
        "你认真的吗？"
      ],
      "speaker": "幽灵B",
      "next": "6jlfm4wy16yf_2"
    },
    "6jlfm4wy16yf_2": {
      "text": [
        "网络就是一种用隐私换便捷的东西。把人类连在一起容易让人没有边界感。"
      ],
      "speaker": "幽灵A",
      "next": "6jlfm4wy16yf_3"
    },
    "6jlfm4wy16yf_3": {
      "text": [
        "你真这么想吗？你不会也这么想我的吧。"
      ],
      "speaker": "幽灵B",
      "next": "6jlfm4wy16yf_4"
    },
    "6jlfm4wy16yf_4": {
      "text": [
        "我该下线了。"
      ],
      "speaker": "幽灵A",
      "choices": [
        {
          "t": "你刚才说，什么爱好者？",
          "to": "t4tedzb0x2yl_1"
        }
      ]
    },
    "gardener_1": {
      "text": [
        "花田中央，那个黑西装的园丁还在铲土。他不抬头，也不停。",
        "他穿着一身剪裁极好的黑西装，铲土的动作精确得像节拍器。",
        "他的头部是一朵直径两米的白玫瑰，半开着，花瓣随着呼吸——或者风——缓缓起伏。",
        "他没有下半身。西装的下摆以下，直接就是土。",
        "你看了很久。他挖的那个坑，从来没有变深。堆出来的土，从来没有变高。"
      ],
      "world": "/dev/zero",
      "next": "gardener_2"
    },
    "gardener_2": {
      "text": [
        "*灰：【头顶的名称轻轻响了一声。像一个很旧的文件被打开，又合上。】"
      ],
      "choices": [
        {
          "t": "离开",
          "to": "vne_end_home"
        }
      ]
    },
    "vne_end_home": {
      "text": [
        "*灰：（demo 到这里收束——回舰结算、调频归航这些引擎机制还没从编辑器里写出来）"
      ],
      "end": true,
      "endnote": "回舰"
    },
    "5thp9j5mgojl_1": {
      "text": [
        "你认真的吗？"
      ],
      "speaker": "幽灵B",
      "next": "5thp9j5mgojl_2"
    },
    "5thp9j5mgojl_2": {
      "text": [
        "网络就是一种用隐私换便捷的东西。把人类连在一起容易让人没有边界感。"
      ],
      "speaker": "幽灵A",
      "next": "5thp9j5mgojl_3"
    },
    "5thp9j5mgojl_3": {
      "text": [
        "你真这么想吗？你不会也这么想我的吧。"
      ],
      "speaker": "幽灵B",
      "next": "5thp9j5mgojl_4"
    },
    "5thp9j5mgojl_4": {
      "text": [
        "我该下线了。"
      ],
      "speaker": "幽灵A",
      "next": "0mnh8o1qj9uu_1"
    },
    "t4tedzb0x2yl_1": {
      "text": [
        "*灰：虽然幽灵没有肢体语言和表情，但你从打字速率判断对方犹疑了。"
      ],
      "next": "t4tedzb0x2yl_2"
    },
    "t4tedzb0x2yl_2": {
      "text": [
        "你不知道这里是干什么的，那你是怎么进来的？"
      ],
      "speaker": "幽灵A",
      "next": "t4tedzb0x2yl_3"
    },
    "t4tedzb0x2yl_3": {
      "text": [
        "嘿，朋友，你多大年纪了？这里不是小孩的游乐园。哦好像也是。哈哈。"
      ],
      "speaker": "幽灵B",
      "next": "0mnh8o1qj9uu_1"
    },
    "0mnh8o1qj9uu_1": {
      "text": [
        "反正如果你不知道这里是做什么的，你还是关掉这个网页吧，好好睡一觉……对了说到睡觉"
      ],
      "speaker": "幽灵A",
      "next": "0mnh8o1qj9uu_2"
    },
    "0mnh8o1qj9uu_2": {
      "text": [
        "*灰：幽灵的声音戛然而止，像PPT里的渐出动画那样消失了。"
      ],
      "next": "0mnh8o1qj9uu_3"
    },
    "0mnh8o1qj9uu_3": {
      "text": [
        "现在才几点啊。喂，你到底怎么进来的，是点击了邮件吗，还是有人散布这个链接？"
      ],
      "speaker": "幽灵B",
      "choices": [
        {
          "t": "点击了邮件",
          "to": "j6lkoks8st2e_1"
        },
        {
          "t": "点击了链接",
          "to": "j6lkoks8st2e_1"
        },
        {
          "t": "我也不知道为什么在这里",
          "to": "zhgqposibu3j_1"
        }
      ]
    },
    "j6lkoks8st2e_1": {
      "text": [
        "嗯……我会把这种情况报告给管理员的。真是的，搞不好又要换域名了……"
      ],
      "speaker": "幽灵B",
      "next": "j6lkoks8st2e_2"
    },
    "j6lkoks8st2e_2": {
      "text": [
        "*灰：这个幽灵也消失了，长椅上空空如也。"
      ],
      "choices": [
        {
          "t": "坐下",
          "to": "5b11o6pllyn0"
        }
      ]
    },
    "zhgqposibu3j_1": {
      "text": [
        "总得是你点击了什么吧，难不成有黑客入侵你的电脑专门给你看这个页面？",
        "……我会把这种情况报告给管理员的。真是的，搞不好又要换域名了……"
      ],
      "speaker": "幽灵B",
      "next": "zhgqposibu3j_2"
    },
    "zhgqposibu3j_2": {
      "text": [
        "*灰：这个幽灵也消失了，长椅上空空如也。"
      ],
      "choices": [
        {
          "t": "坐下",
          "to": "5b11o6pllyn0"
        }
      ]
    },
    "5b11o6pllyn0": {
      "text": [
        "椅子能坐，椅背上有奇怪的纹理。",
        "お母さん",
        "엄마",
        "妈妈",
        "mother",
        "mère",
        "……"
      ],
      "choices": [
        {
          "t": "站起来",
          "to": "mcsl354jbsvh"
        },
        {
          "t": "继续坐",
          "to": "40ffofsi8s26"
        }
      ],
      "flags": {
        "已与幽灵搭话": 1
      }
    },
    "40ffofsi8s26": {
      "text": [
        "你又坐了一会，观看这里的风景……实在没什么观赏性，假如不是电子数据，在这样湿润的地方走来走去、乱丢垃圾，肯定会变得脏兮兮。",
        "又过了一会，一名幽灵把你挤下了长椅。"
      ],
      "next": "mcsl354jbsvh"
    }
  },
  "items": {
    "脐带剪": {
      "icon": "✂️",
      "desc": "使命只有剪开。",
      "use": {
        "text": "剪开",
        "to": "l50fdbkjyeor",
        "consume": false
      }
    }
  }
};

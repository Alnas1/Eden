/* EDEN GitHub 完整草稿读写
 * 只访问 Alnas1/Eden 的 editor-drafts 分支，绝不写入 main。
 * 令牌由调用方传入，不写死、不打印，也不放进错误消息。
 */
(function (global) {
  'use strict';

  var OWNER = 'Alnas1';
  var REPO = 'Eden';
  var BRANCH = 'editor-drafts';
  var PATH = 'drafts/miu-current.json';
  var TOKEN_STORAGE_KEY = 'eden-github-token-v1';
  var DEFAULT_COMMIT_MESSAGE = 'Update editor draft via VNE';
  var API_ROOT = 'https://api.github.com';

  var REF_URL = '/repos/' + OWNER + '/' + REPO + '/git/ref/heads/' + BRANCH;
  var MAIN_REF_URL = '/repos/' + OWNER + '/' + REPO + '/git/ref/heads/main';
  var REFS_URL = '/repos/' + OWNER + '/' + REPO + '/git/refs';
  var CONTENTS_URL = '/repos/' + OWNER + '/' + REPO + '/contents/' + PATH + '?ref=' + BRANCH;

  var BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  var BASE64_LOOKUP = {};
  var alphabetIndex;

  for (alphabetIndex = 0; alphabetIndex < BASE64_ALPHABET.length; alphabetIndex += 1) {
    BASE64_LOOKUP[BASE64_ALPHABET.charAt(alphabetIndex)] = alphabetIndex;
  }

  function makeError(code, message, status) {
    var error = new Error(message);
    error.name = 'EdenRepoError';
    error.code = code;
    if (typeof status === 'number' && status > 0) {
      error.status = status;
    }
    return error;
  }

  function invalidError(message) {
    return makeError('INVALID', message);
  }

  function getStorage() {
    var storage;
    try {
      if (global && global.localStorage) {
        storage = global.localStorage;
        if (storage) return storage;
      }
    } catch (error) {
      /* 某些隐私模式下读取 localStorage 本身就会抛错。 */
    }
    try {
      if (typeof window !== 'undefined' && window && window.localStorage) {
        return window.localStorage;
      }
    } catch (error) {
      /* 同上：存储不可用时按“没有保存过令牌”处理。 */
    }
    return null;
  }

  function getToken() {
    var value;
    try {
      var storage = getStorage();
      if (!storage) return '';
      value = storage.getItem(TOKEN_STORAGE_KEY);
      return value == null ? '' : String(value).trim();
    } catch (error) {
      return '';
    }
  }

  function setToken(token) {
    try {
      var storage = getStorage();
      if (storage) {
        storage.setItem(TOKEN_STORAGE_KEY, token == null ? '' : String(token).trim());
      }
    } catch (error) {
      /* 存储失败不影响本次手动传入令牌的保存。 */
    }
  }

  function clearToken() {
    try {
      var storage = getStorage();
      if (storage) storage.removeItem(TOKEN_STORAGE_KEY);
    } catch (error) {
      /* 忽略不可用的 localStorage。 */
    }
  }

  function requireToken(token) {
    var normalized = token == null ? '' : String(token).trim();
    if (!normalized) {
      throw invalidError('请先填写 GitHub 令牌。');
    }
    return normalized;
  }

  function resolveFetch(fetchImpl) {
    if (typeof fetchImpl === 'function') return fetchImpl;
    if (global && typeof global.fetch === 'function') {
      return function (url, options) {
        return global.fetch(url, options);
      };
    }
    if (typeof globalThis !== 'undefined' && globalThis && typeof globalThis.fetch === 'function') {
      return function (url, options) {
        return globalThis.fetch(url, options);
      };
    }
    return null;
  }

  function readResponseJson(response) {
    if (!response || typeof response.json !== 'function') {
      return Promise.resolve(null);
    }
    return Promise.resolve()
      .then(function () {
        return response.json();
      })
      .then(function (data) {
        return data;
      }, function () {
        return null;
      });
  }

  function httpError(status, githubMessage) {
    var message;
    var code;

    if (status === 401) {
      code = 'AUTH';
      message = 'GitHub 令牌无效或已过期，请重新填写令牌后再试。';
    } else if (status === 403) {
      code = 'FORBIDDEN';
      message = '没有权限访问这个仓库，或 GitHub 请求已被限制；请检查令牌的 Contents 读写权限后再试。';
    } else if (status === 404) {
      code = 'NOT_FOUND';
      message = '找不到 GitHub 仓库、分支或草稿文件，请检查仓库 Alnas1/Eden 和 editor-drafts 分支。';
    } else if (status === 409) {
      code = 'CONFLICT';
      message = '保存冲突：远端草稿可能刚被另一台设备更新，请先读回或下载备份，不要覆盖。';
    } else if (status === 422 && /already exists/i.test(String(githubMessage || ''))) {
      code = 'EXISTS';
      message = 'editor-drafts 分支可能已经存在，请重新读取后再试。';
    } else if (status >= 500) {
      code = 'API';
      message = 'GitHub 暂时无法完成请求（HTTP ' + status + '），请稍后重试；请先保留本地草稿或下载备份。';
    } else {
      code = 'API';
      message = 'GitHub 请求没有成功（HTTP ' + (status || '未知') + '），请检查网络、令牌权限和仓库状态后再试。';
    }

    return makeError(code, message, status);
  }

  function apiRequest(method, url, token, body, fetchImpl, allowNotFound) {
    var headers = {
      'Accept': 'application/vnd.github+json',
      'Authorization': 'Bearer ' + token,
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json'
    };
    var requestOptions = {
      method: method,
      headers: headers
    };

    if (body !== undefined) {
      requestOptions.body = JSON.stringify(body);
    }

    return Promise.resolve()
      .then(function () {
        var doFetch = resolveFetch(fetchImpl);
        if (!doFetch) {
          throw makeError('NETWORK', '当前浏览器无法连接 GitHub，请检查网络或换用支持联网请求的浏览器。');
        }
        return doFetch(API_ROOT + url, requestOptions);
      })
      .then(null, function () {
        throw makeError('NETWORK', '无法连接 GitHub，请检查网络后再试；当前草稿仍保留在编辑页，请先下载备份。');
      })
      .then(function (response) {
        var status = response && typeof response.status === 'number'
          ? response.status
          : (response && response.ok ? 200 : 0);

        return readResponseJson(response).then(function (data) {
          if (status >= 200 && status < 300) {
            return data == null ? {} : data;
          }
          if (status === 404 && allowNotFound) {
            return null;
          }
          var githubMessage = data && typeof data.message === 'string' ? data.message : '';
          throw httpError(status, githubMessage);
        });
      });
  }

  function ensureBranch(token, fetchImpl) {
    return apiRequest('GET', REF_URL, token, undefined, fetchImpl, true)
      .then(function (branch) {
        if (branch) return;

        return apiRequest('GET', MAIN_REF_URL, token, undefined, fetchImpl, false)
          .then(function (mainBranch) {
            var mainSha = mainBranch && mainBranch.object && mainBranch.object.sha;
            if (!mainSha) {
              throw makeError('API', '无法读取 main 分支的当前版本，因此没有创建 editor-drafts 草稿分支。');
            }

            return apiRequest('POST', REFS_URL, token, {
              ref: 'refs/heads/' + BRANCH,
              sha: mainSha
            }, fetchImpl, false).then(null, function (error) {
              /* 并发首次保存时，另一次请求可能已经建好分支；确认一次即可。 */
              if (error && error.status === 422) {
                return apiRequest('GET', REF_URL, token, undefined, fetchImpl, false);
              }
              throw error;
            });
          });
      });
  }

  function getExistingFileSha(token, fetchImpl) {
    return apiRequest('GET', CONTENTS_URL, token, undefined, fetchImpl, true)
      .then(function (file) {
        if (!file) return null;
        if (!file.sha) {
          throw makeError('API', '远端已有草稿，但没有读到文件版本号；为避免覆盖，本次没有保存。请先读回或下载备份。');
        }
        return file.sha;
      });
  }

  function saveDraft(options) {
    options = options || {};

    var token;
    var content;
    var message;
    try {
      token = requireToken(options.token);
      if (typeof options.content !== 'string' || options.content.length === 0) {
        throw invalidError('要保存的草稿内容为空，请先确认编辑器里有完整内容。');
      }
      content = options.content;
      message = options.message == null ? DEFAULT_COMMIT_MESSAGE : String(options.message);
      if (!message.trim()) message = DEFAULT_COMMIT_MESSAGE;
    } catch (error) {
      return Promise.reject(error);
    }

    var fetchImpl = options.fetch;

    return ensureBranch(token, fetchImpl)
      .then(function () {
        return getExistingFileSha(token, fetchImpl);
      })
      .then(function (sha) {
        var body = {
          message: message,
          content: encodeBase64Utf8(content),
          branch: BRANCH
        };
        if (sha) body.sha = sha;
        return apiRequest('PUT', CONTENTS_URL, token, body, fetchImpl, false);
      })
      .then(function (result) {
        result = result || {};
        return {
          ok: true,
          commitSha: result.commit && result.commit.sha ? result.commit.sha : null,
          fileSha: result.content && result.content.sha ? result.content.sha : null,
          branch: BRANCH,
          path: PATH
        };
      });
  }

  function loadDraft(options) {
    options = options || {};

    var token;
    try {
      token = requireToken(options.token);
    } catch (error) {
      return Promise.reject(error);
    }

    var fetchImpl = options.fetch;
    return apiRequest('GET', CONTENTS_URL, token, undefined, fetchImpl, true)
      .then(function (file) {
        if (!file) {
          return { ok: true, exists: false };
        }
        if (file.encoding && file.encoding !== 'base64') {
          throw makeError('API', 'GitHub 返回了无法识别的草稿编码，请检查远端 drafts/miu-current.json。');
        }
        if (typeof file.content !== 'string') {
          throw makeError('API', 'GitHub 返回的草稿内容不完整，请稍后重试或直接检查远端文件。');
        }
        return {
          ok: true,
          exists: true,
          content: decodeBase64Utf8(file.content),
          sha: file.sha || null
        };
      });
  }

  /* 手写 UTF-8 与 Base64，避免大 JSON 调用 btoa 时展开参数导致栈溢出。 */
  function utf8Bytes(text) {
    var bytes = [];
    var index;
    for (index = 0; index < text.length; index += 1) {
      var codePoint = text.charCodeAt(index);

      if (codePoint >= 0xD800 && codePoint <= 0xDBFF) {
        var next = index + 1 < text.length ? text.charCodeAt(index + 1) : 0;
        if (next >= 0xDC00 && next <= 0xDFFF) {
          codePoint = 0x10000 + ((codePoint - 0xD800) << 10) + (next - 0xDC00);
          index += 1;
        } else {
          codePoint = 0xFFFD;
        }
      } else if (codePoint >= 0xDC00 && codePoint <= 0xDFFF) {
        codePoint = 0xFFFD;
      }

      if (codePoint <= 0x7F) {
        bytes.push(codePoint);
      } else if (codePoint <= 0x7FF) {
        bytes.push(0xC0 | (codePoint >> 6));
        bytes.push(0x80 | (codePoint & 0x3F));
      } else if (codePoint <= 0xFFFF) {
        bytes.push(0xE0 | (codePoint >> 12));
        bytes.push(0x80 | ((codePoint >> 6) & 0x3F));
        bytes.push(0x80 | (codePoint & 0x3F));
      } else {
        bytes.push(0xF0 | (codePoint >> 18));
        bytes.push(0x80 | ((codePoint >> 12) & 0x3F));
        bytes.push(0x80 | ((codePoint >> 6) & 0x3F));
        bytes.push(0x80 | (codePoint & 0x3F));
      }
    }
    return bytes;
  }

  function encodeBase64Utf8(text) {
    var bytes = utf8Bytes(text);
    var output = [];
    var chunk = '';
    var index;

    for (index = 0; index < bytes.length; index += 3) {
      var remaining = bytes.length - index;
      var first = bytes[index];
      var second = remaining > 1 ? bytes[index + 1] : 0;
      var third = remaining > 2 ? bytes[index + 2] : 0;
      var triplet = (first << 16) | (second << 8) | third;

      chunk += BASE64_ALPHABET.charAt((triplet >> 18) & 63);
      chunk += BASE64_ALPHABET.charAt((triplet >> 12) & 63);
      chunk += remaining > 1 ? BASE64_ALPHABET.charAt((triplet >> 6) & 63) : '=';
      chunk += remaining > 2 ? BASE64_ALPHABET.charAt(triplet & 63) : '=';

      if (chunk.length >= 16384) {
        output.push(chunk);
        chunk = '';
      }
    }

    if (chunk) output.push(chunk);
    return output.join('');
  }

  function decodeBase64Utf8(encoded) {
    var clean = String(encoded).replace(/\s+/g, '');
    var bytes = [];
    var index;

    if (clean.length % 4 === 2) {
      clean += '==';
    } else if (clean.length % 4 === 3) {
      clean += '=';
    }

    if (!clean || clean.length % 4 !== 0) {
      throw makeError('API', 'GitHub 返回的草稿内容无法解码，请检查远端文件后重试。');
    }

    for (index = 0; index < clean.length; index += 4) {
      var firstChar = clean.charAt(index);
      var secondChar = clean.charAt(index + 1);
      var thirdChar = clean.charAt(index + 2);
      var fourthChar = clean.charAt(index + 3);
      var first = BASE64_LOOKUP[firstChar];
      var second = BASE64_LOOKUP[secondChar];
      var third = thirdChar === '=' ? 0 : BASE64_LOOKUP[thirdChar];
      var fourth = fourthChar === '=' ? 0 : BASE64_LOOKUP[fourthChar];

      if (first === undefined || second === undefined || third === undefined || fourth === undefined ||
          firstChar === '=' || secondChar === '=' ||
          (thirdChar === '=' && fourthChar !== '=')) {
        throw makeError('API', 'GitHub 返回的草稿内容无法解码，请检查远端文件后重试。');
      }

      bytes.push((first << 2) | (second >> 4));
      if (thirdChar !== '=') {
        bytes.push(((second & 15) << 4) | (third >> 2));
      }
      if (fourthChar !== '=') {
        bytes.push(((third & 3) << 6) | fourth);
      }
    }

    return utf8FromBytes(bytes);
  }

  function utf8FromBytes(bytes) {
    var output = [];
    var chunk = '';
    var index = 0;

    while (index < bytes.length) {
      var first = bytes[index++];
      var codePoint;
      var continuationCount;
      var minimum;

      if (first <= 0x7F) {
        codePoint = first;
        continuationCount = 0;
        minimum = 0;
      } else if (first >= 0xC2 && first <= 0xDF) {
        codePoint = first & 0x1F;
        continuationCount = 1;
        minimum = 0x80;
      } else if (first >= 0xE0 && first <= 0xEF) {
        codePoint = first & 0x0F;
        continuationCount = 2;
        minimum = 0x800;
      } else if (first >= 0xF0 && first <= 0xF4) {
        codePoint = first & 0x07;
        continuationCount = 3;
        minimum = 0x10000;
      } else {
        throw makeError('API', 'GitHub 返回的草稿不是有效的 UTF-8 文本，无法安全解码。');
      }

      if (index + continuationCount > bytes.length) {
        throw makeError('API', 'GitHub 返回的草稿不是有效的 UTF-8 文本，无法安全解码。');
      }

      var continuationIndex;
      for (continuationIndex = 0; continuationIndex < continuationCount; continuationIndex += 1) {
        var continuation = bytes[index++];
        if ((continuation & 0xC0) !== 0x80) {
          throw makeError('API', 'GitHub 返回的草稿不是有效的 UTF-8 文本，无法安全解码。');
        }
        codePoint = (codePoint << 6) | (continuation & 0x3F);
      }

      if (codePoint < minimum || codePoint > 0x10FFFF ||
          (codePoint >= 0xD800 && codePoint <= 0xDFFF)) {
        throw makeError('API', 'GitHub 返回的草稿不是有效的 UTF-8 文本，无法安全解码。');
      }

      if (codePoint <= 0xFFFF) {
        chunk += String.fromCharCode(codePoint);
      } else {
        codePoint -= 0x10000;
        chunk += String.fromCharCode(0xD800 + (codePoint >> 10));
        chunk += String.fromCharCode(0xDC00 + (codePoint & 0x3FF));
      }

      if (chunk.length >= 8192) {
        output.push(chunk);
        chunk = '';
      }
    }

    if (chunk) output.push(chunk);
    return output.join('');
  }

  var api = {
    tokenStorageKey: TOKEN_STORAGE_KEY,
    TOKEN_STORAGE_KEY: TOKEN_STORAGE_KEY,
    OWNER: OWNER,
    REPO: REPO,
    BRANCH: BRANCH,
    PATH: PATH,
    getToken: getToken,
    setToken: setToken,
    clearToken: clearToken,
    saveDraft: saveDraft,
    loadDraft: loadDraft
  };

  if (typeof window !== 'undefined') {
    window.EdenRepo = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));

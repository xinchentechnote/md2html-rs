// 复制时把复杂公式转为 PNG：公众号编辑器会重写 KaTeX 的定位/表格样式。
// 单个字母直接复制为斜体文字，避免为一个字符生成图片。
// 预览继续使用可缩放的 KaTeX HTML；图片只进入复制内容。
(function () {
  'use strict'

  var mathImages = new WeakMap()

  function rasterizeMath(el) {
    if (mathImages.has(el)) return mathImages.get(el)
    var task = new Promise(function (resolve, reject) {
      var rect = el.getBoundingClientRect()
      if (rect.width < 1 || rect.height < 1) return reject(new Error('公式尺寸无效'))
      var pad = getComputedStyle(el).display === 'block' ? 6 : 2
      var width = Math.ceil(rect.width) + pad * 2
      var height = Math.ceil(rect.height) + pad * 2
      var parentStyle = getComputedStyle(el.parentElement || el)
      var wrapper = document.createElementNS('http://www.w3.org/1999/xhtml', 'div')
      wrapper.style.cssText = 'display:inline-block;padding:' + pad + 'px;' +
        'font-size:' + parentStyle.fontSize + ';line-height:' + parentStyle.lineHeight + ';' +
        'font-family:' + parentStyle.fontFamily + ';color:' + parentStyle.color + ';'
      wrapper.appendChild(el.cloneNode(true))
      var content = new XMLSerializer().serializeToString(wrapper)
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '">' +
        '<foreignObject width="100%" height="100%">' + content + '</foreignObject></svg>'
      var url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
      var image = new Image()
      image.onload = function () {
        try {
          var canvas = document.createElement('canvas')
          canvas.width = width * 2
          canvas.height = height * 2
          var ctx = canvas.getContext('2d')
          ctx.scale(2, 2)
          ctx.drawImage(image, 0, 0)
          resolve(canvas.toDataURL('image/png'))
        } catch (err) { reject(err) }
      }
      image.onerror = function () {
        reject(new Error('浏览器无法生成公式图片'))
      }
      image.src = url
    })
    mathImages.set(el, task)
    return task
  }

  function prepareMath(root) {
    var nodes = Array.prototype.slice.call(root.querySelectorAll('[data-md2html-math]'))
    return Promise.all(nodes.map(function (el) {
      if (el.hasAttribute('data-md2html-math-letter')) return 'letter'
      return rasterizeMath(el).catch(function () { return null })
    }))
  }

  function legacyCopy(node) {
    var holder = document.createElement('div')
    holder.style.cssText = 'position:fixed;left:-9999px;top:0'
    holder.appendChild(node)
    document.body.appendChild(holder)
    var range = document.createRange()
    range.selectNodeContents(node)
    var selection = window.getSelection()
    selection.removeAllRanges()
    selection.addRange(range)
    var copied = document.execCommand('copy')
    selection.removeAllRanges()
    holder.remove()
    if (!copied) throw new Error('浏览器拒绝写入剪贴板')
  }

  async function copyArticle(root, button) {
    var originalText = button.textContent
    button.disabled = true
    button.textContent = '正在准备公式…'
    try {
      var originals = Array.prototype.slice.call(root.querySelectorAll('[data-md2html-math]'))
      var images = await prepareMath(root)
      var clone = root.cloneNode(true)
      clone.querySelectorAll('[data-md2html-block="header"]').forEach(function (node) { node.remove() })
      var copies = clone.querySelectorAll('[data-md2html-math]')
      for (var i = 0; i < originals.length; i++) {
        var letter = originals[i].getAttribute('data-md2html-math-letter')
        if (letter !== null) {
          var span = document.createElement('span')
          span.textContent = letter
          span.style.cssText = "font-family:'Times New Roman',Georgia,'Songti SC',serif;font-style:italic"
          copies[i].replaceWith(span)
          continue
        }
        if (!images[i]) continue
        var img = document.createElement('img')
        img.src = images[i]
        img.alt = '数学公式'
        var display = getComputedStyle(originals[i]).display === 'block'
        var bounds = originals[i].getBoundingClientRect()
        var padding = display ? 12 : 4
        img.style.cssText = display
          ? 'display:block;max-width:100%;width:' + (Math.ceil(bounds.width) + padding) + 'px;height:auto;margin:0 auto'
          : 'display:inline-block;vertical-align:middle;max-width:100%;width:' + (Math.ceil(bounds.width) + padding) + 'px;height:auto'
        copies[i].replaceWith(img)
      }
      // 标记只用于预览/复制，不传入公众号正文。
      clone.querySelectorAll('[data-md2html-math]').forEach(function (node) {
        node.removeAttribute('data-md2html-math')
        node.removeAttribute('data-md2html-math-letter')
      })
      if (navigator.clipboard && window.ClipboardItem) {
        var html = clone.innerHTML
        try {
          await navigator.clipboard.write([new ClipboardItem({
            'text/html': new Blob([html], { type: 'text/html' }),
            'text/plain': new Blob([clone.innerText || clone.textContent], { type: 'text/plain' }),
          })])
        } catch (err) { legacyCopy(clone) }
      } else {
        legacyCopy(clone)
      }
      button.textContent = images.indexOf(null) < 0 ? '已复制 ✓' : '已复制（部分公式保留原样）'
    } catch (err) {
      button.textContent = '复制失败：' + err.message
    } finally {
      button.disabled = false
      setTimeout(function () { button.textContent = originalText }, 2500)
    }
  }

  window.md2htmlPrepareMath = prepareMath
  window.md2htmlCopyArticle = copyArticle
})()

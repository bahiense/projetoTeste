package com.bahiense.leitura

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * O que a página (assets/app.js) pede ao lado nativo, pelo objeto `Leitura`.
 *
 * Este app não fala com o Claude: as aulas de cada sessão de leitura e as
 * correções do caderno são feitas na Leitura Guiada dentro do Claude, pelo plano,
 * e chegam aqui pelo arquivo de cópia (Copias.kt). Aqui ficam:
 *
 *   files/aulas/<id>/meta.json   título, tipo, disciplina (grupo), ordem
 *   files/aulas/<id>/aula.json   a aula pronta
 *   files/aulas/<id>/dossie.md   o material da aula
 *   files/textos/<id>.json       um texto da pasta: {meta, conteudo} (versões, leituras críticas, escaletas)
 *   files/leituras/<id>.json     uma leitura desmontada
 */
class Ponte(private val activity: MainActivity, private val web: WebView) {

    private val principal = Handler(Looper.getMainLooper())

    // ------------------------------------------------------------ aulas

    @JavascriptInterface
    fun listar(): String {
        val lista = JSONArray()
        (raiz().listFiles() ?: emptyArray())
            .mapNotNull { lerMeta(it.name) }
            .sortedByDescending { it.optLong("criada") }
            .forEach { lista.put(it) }
        return lista.toString()
    }

    @JavascriptInterface
    fun ler(id: String): String = arquivo(id, "aula.json")?.readText() ?: ""

    @JavascriptInterface
    fun dossie(id: String): String = arquivo(id, "dossie.md")?.readText() ?: ""

    @JavascriptInterface
    fun renomear(id: String, titulo: String) {
        val m = lerMeta(id) ?: return
        salvarMeta(id, m.put("titulo", titulo.trim().take(120)))
    }

    /** Tipo de material e grupo (disciplina, livro…), organizados no celular. */
    @JavascriptInterface
    fun organizar(id: String, json: String) {
        val m = lerMeta(id) ?: return
        val o = try { JSONObject(json) } catch (e: Exception) { return }
        for (k in listOf("tipoMaterial", "parte", "ordem", "grupo")) m.remove(k)
        o.optString("tipoMaterial").takeIf { it.matches(Regex("^[a-z]{1,20}$")) }?.let { m.put("tipoMaterial", it) }
        o.optString("parte").takeIf { it.isNotBlank() }?.let { m.put("parte", it.take(120)) }
        o.optInt("ordem", 0).takeIf { it > 0 }?.let { m.put("ordem", it) }
        o.optJSONObject("grupo")?.let { g -> Copias.grupoLimpo(g)?.let { m.put("grupo", it) } }
        salvarMeta(id, m)
    }

    @JavascriptInterface
    fun apagar(id: String) {
        if (!valido(id)) return
        File(raiz(), id).deleteRecursively()
    }

    // ------------------------------------------------------------ pasta de textos e leituras

    /** Todos os textos da pasta: [{meta, conteudo}]. */
    @JavascriptInterface
    fun textos(): String = listarJson("textos")

    @JavascriptInterface
    fun leituras(): String = listarJson("leituras")

    private fun listarJson(pasta: String): String {
        val lista = JSONArray()
        (File(activity.filesDir, pasta).listFiles() ?: emptyArray()).forEach { f ->
            try { lista.put(JSONObject(f.readText())) } catch (_: Exception) { }
        }
        return lista.toString()
    }

    // ------------------------------------------------------------ levar um rascunho para o Claude

    /** Copia um texto (um rascunho escrito no celular) para colar no Claude. */
    @JavascriptInterface
    fun copiar(texto: String) {
        principal.post {
            val cm = activity.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            cm.setPrimaryClip(ClipData.newPlainText("Leitura Guiada", texto))
            chamar("__aviso", JSONObject().put("texto", "Texto copiado. Agora toque em Abrir a Leitura no Claude e, lá, em 📱 Colar texto escrito no celular."))
        }
    }

    /** Abre o menu de compartilhar com o texto (WhatsApp para si mesmo, e-mail, Drive…). */
    @JavascriptInterface
    fun compartilhar(titulo: String, texto: String) {
        principal.post {
            val envio = Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(Intent.EXTRA_SUBJECT, titulo.take(120))
                putExtra(Intent.EXTRA_TEXT, texto)
            }
            try { activity.startActivity(Intent.createChooser(envio, "Enviar o texto")) } catch (_: Exception) { }
        }
    }

    // ------------------------------------------------------------ arquivos

    private fun raiz() = File(activity.filesDir, "aulas").apply { mkdirs() }
    private fun valido(id: String) = id.matches(Regex("^[a-z0-9]{1,20}$"))
    private fun arquivo(id: String, nome: String): File? =
        if (valido(id)) File(File(raiz(), id), nome).takeIf { it.exists() } else null

    private fun lerMeta(id: String): JSONObject? = try {
        arquivo(id, "meta.json")?.readText()?.let { JSONObject(it) }
    } catch (e: Exception) { null }

    @Synchronized
    private fun salvarMeta(id: String, meta: JSONObject) {
        val pasta = File(raiz(), id)
        if (!pasta.exists()) return
        val tmp = File(pasta, "meta.json.tmp")
        tmp.writeText(meta.toString())
        tmp.renameTo(File(pasta, "meta.json"))
    }

    fun chamar(funcao: String, json: JSONObject) {
        principal.post { web.evaluateJavascript("window.$funcao && window.$funcao($json)", null) }
    }

    companion object {
        const val AUTORIDADE = "com.bahiense.leitura.arquivos"
    }
}

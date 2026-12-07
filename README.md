# riordina-messaggi

Modifica (mod) per Claude Code, tutta in italiano.

Quando scrivi, o detti a voce, un messaggio lungo e disordinato, la mod lo trattiene prima che arrivi a Claude e mostra una barra sopra la casella del messaggio:

1. **Riordinalo**: Claude ti fa 2-3 domande su ciò che manca (rispondi nella casella e premi Invio), poi riscrive il messaggio in quattro parti: *Il lavoro*, *Il perché*, *I paletti*, *Quando è finito*.
2. **Invialo così**: lo manda com'è.
3. **Rimettilo nella casella**: te lo restituisce per modificarlo.

Il messaggio riordinato si può inviare, modificare nella casella o scartare per tornare all'originale. I messaggi corti passano come sempre.

## Installazione

Dal prompt di Claude Code nel terminale:

```
/plugin install riordina-messaggi --marketplace Extenebrishub/riordina-messaggi
```

Rispondi `y` per aggiungere il marketplace, poi scegli dove installarla (Invio per l'utente).

Da una shell:

```
claude plugin install riordina-messaggi --marketplace Extenebrishub/riordina-messaggi
```

Nell'app desktop, dove `/plugin` non funziona: clicca **+** accanto alla casella del messaggio, poi **Plugins**, **Add marketplace** con `Extenebrishub/riordina-messaggi`, poi **Add plugin**.

## Impostazioni e uso

- **Lunghezza minima (parole)**: per default 120. Sotto questa soglia i messaggi passano senza fermarsi.
- Comando `/riordina <testo>` per riordinare anche un messaggio corto.
- Le domande e la riscrittura usano il modello Sonnet e contano nei consumi della sessione, solo quando premi "Riordinalo".
- Passano sempre, anche se lunghi, i messaggi che non hai scritto tu: quelli di altre chat o di altre mod, gli avvisi automatici dell'app ("la sessione ha finito un turno"), il primo messaggio di una chat aperta da un'altra chat (quello che l'app fa iniziare con la riga "Background (from the session that started this one)") e i messaggi che iniziano con "Incarico della Regia", la frase con cui una chat che coordina le altre apre i suoi incarichi.

## Quadro comandi

La mod si può accendere e spegnere dal pannello della mod [quadro-comandi](https://github.com/Extenebrishub/quadro-comandi) (comando `/quadro`). Lo stato sta nel file comune `~/.claude/mod-italiane/interruttori.json`: se il file manca, la mod è accesa. Spenta, non fa niente: i messaggi lunghi partono così come sono, senza chiamate al modello.

## Ringraziamenti

L'idea viene dalla mod *brain-dump* di [Ben AI](https://www.benai.co) e dalle sue varianti pubblicate su GitHub. Questa versione è stata riscritta da zero, in italiano.

## Autori

Alessio e Claude Code. Licenza MIT.

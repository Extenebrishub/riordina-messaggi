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

## Ringraziamenti

L'idea viene dalla mod *brain-dump* di [Ben AI](https://www.benai.co) e dalle sue varianti pubblicate su GitHub. Questa versione è stata riscritta da zero, in italiano.

## Autori

Alessio e Claude Code. Licenza MIT.

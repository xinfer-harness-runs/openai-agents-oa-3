const sections = [
  [
    "What is Guandan",
    "什么是掼蛋",
    [
      [
        "Guandan is a race to pass ace, played by two pairs. Your partner sits opposite you. Shuffle two decks with their jokers together and deal all 108 cards, 27 to each player. Both teams start at 2.",
        "掼蛋是四人两队的升级游戏，先打过 A 的队获胜。对面是你的搭档。两副牌连大小王共 108 张，洗匀后每人发 27 张。双方都从 2 开始。",
      ],
    ],
  ],
  [
    "How to play",
    "玩法",
    [
      [
        "A random player leads the first hand. Select a card or a group and press Play. Hint selects a legal play if one is available. Play goes counterclockwise to your right. Beat the last play or press Pass. You can come back in if someone else raises. A leader must play.",
        "首局随机选一人先出。选好牌后按「出牌」，也可以按「提示」选择能出的牌。按逆时针方向轮到右手边的下家。跟牌要大过桌上最大的牌，也可按「过」。别人压牌后你还能再跟。领出时不能过。",
      ],
      [
        "Empty your hand as early as you can, then help your partner by leaving them the lead. Watch the card counts. If your partner has one card left, a low single may bring them home.",
        "尽早打完手牌，也要设法把出牌权留给搭档。注意大家的剩余张数。比如对家只剩一张时，领出一张小单牌可能就能帮他走完。",
      ],
    ],
  ],
  [
    "The rules",
    "规则",
    [
      [
        "The hand level starts at 2. For singles, pairs, triples, full houses and bombs, ranks rise from 2 through 10, J, Q, K and A. Move the level cards above A. The small joker beats those, and the big joker beats everything in singles. At level 8, an 8 beats an ace. Suits never break ties.",
        "首局打 2。单张、对子、三张、三带二和炸弹按 2 至 10、J、Q、K、A 升序排列，级牌从原位升到 A 之上，再往上是小王、大王。例如打 8 时，8 大过 A。花色不分大小。",
      ],
      [
        "Follow with the same shape and size at a strictly higher rank. Play a single, two or three of a rank, or a full house (three of one rank plus two of another). Compare full houses by the triple alone. Jokers can only go alone, in matching pairs or as all four jokers.",
        "跟牌要同牌型、同张数且更大。可出单张、同点数的对子或三张，或三张带另一点数的一对。三带二只比三张。王只能单出、出一对相同的王或出四大天王。",
      ],
      [
        "Runs use natural ranks, even for level cards. Compare the top rank. Make a straight of five mixed suits, three consecutive pairs or two consecutive triples. A can sit low (A2345, AA2233, AAA222) or high (10JQKA, QQKKAA, KKKAAA). Never wrap around as in JQKA2.",
        "顺子、三连对、钢板和同花顺中级牌按原点数算，比最高点数。顺子是不同花色的连续五张，三连对是连续三对，钢板是连续两组三张。A 可作最小（A2345、AA2233、AAA222）或最大（10JQKA、QQKKAA、KKKAAA），不能首尾相连，如 JQKA2。",
      ],
      [
        "Bombs beat ordinary plays. From weakest to strongest come four of a rank, five of a rank, a straight flush (five in sequence of one suit), six through ten of a rank, then the four jokers. Equal sizes compare by rank. For example, five aces lose to a straight flush, which loses to six threes.",
        "炸弹能压普通牌型。从小到大为同点四张、五张、同花顺（同花色连续五张）、同点六至十张、四大天王。同张数炸弹比点数。例如五个 A 打不过同花顺，同花顺打不过六个 3。",
      ],
      [
        "The two wild hearts of the hand level may each stay as they are or become any non-joker, even together. At level 5, a heart 5 with a 9 makes a pair of nines. With a mixed 6789 it completes 6789–10. Take the highest reading that fits the play you follow, including any winning bomb.",
        "两张红桃级牌叫逢人配，可当自己或除王外任意牌，也可同时用。打 5 时红桃 5 配一张 9 是对 9，配杂色 6789 算 6789加10。按可成立的最大牌型算，跟牌时限所跟牌型或能压过它的炸弹。",
      ],
      [
        "Skip anyone out of cards. When all other active players pass after a play, its owner leads a new trick. If they went out, their partner leads. Once both partners of either team are out, rank anyone left in turn order starting after the last finisher.",
        "出完牌的人跳过不再跟牌。其他有牌的人都过后，最后出牌者重新领出；若已走完则由搭档接风。任一队两人都出完，本局结束，剩下的人从最后走完者的下家起依次定名次。",
      ],
      [
        "Only the team finishing first advances. Gain three levels if the partner is second, two if third, one if fourth. Stop at A. The new level sets the next hand. Reaching A alone is not a win. While playing at A, a team already at A must finish first and second or first and third. First and fourth stays at A with unlimited retries.",
        "只有头游一方升级。搭档是二游升三级、三游升两级、末游升一级，最多升到 A。下局打该队的新级别。升到 A 还要过 A：本局打 A 且本队已在 A，要拿头游和二游或头游和三游才获胜。头游配末游仍留在 A，重试次数不限。",
      ],
      [
        "After each new deal except the first, fourth gives tribute to first. If first and second were partners, both opponents give. Give your highest card at the new level, excluding wild hearts. Choose among ties. The higher tribute goes to first, the other to second. On a tie, the giver next after first gives to first.",
        "首局以外，每次发完牌末游向头游进贡。头游二游同队时，对方两人都进贡。按新级别选除逢人配外最大的牌，同点可任选。较大的给头游，另一张给二游。一样大时头游的下家给头游。",
      ],
      [
        "For return tribute, give your giver any 2 through 10, even a level card, or your lowest card if you have none. The giver to first leads. If the giver or the two givers together hold both big jokers, refuse tribute, skip the exchange and let first lead.",
        "还贡时给原进贡者任意一张 2 至 10，包括级牌。没有就还最小的牌。向头游进贡的人先出。若进贡方一人或两人合计拿到两张大王，则抗贡，无需交换，头游先出。",
      ],
    ],
  ],
] as const;
export function About({ zh }: { zh: boolean }) {
  return (
    <article>
      <h1>{zh ? "关于掼蛋" : "About Guandan"}</h1>
      {sections.map(([en, cn, paragraphs]) => (
        <section key={en}>
          <h2>{zh ? cn : en}</h2>
          {paragraphs.map((pair) => (
            <p key={pair[0]}>{pair[+zh]}</p>
          ))}
        </section>
      ))}
    </article>
  );
}

// What the papers make of each ready-made answer: one line per question, one part per answer, in the order of the answers in questions.ts and owners.ts.
//
// A part follows "{Name} says", so it is reported speech: "the hard part is keeping the belt". A part that starts with + has a verb of its own and follows
// the name directly: "+has ruled out a rematch". It only ever says what the answer says: nothing sharper, nothing added. Everybody is "they".
// These are for answers left as they were. Whoever puts it in his own words is quoted, and never summed up.
//
// {name} is who the question is about, {mine} the team of whoever speaks. {team} {other} {old} {track} {next} {place} {run} {above} {below} come from the question.
const SAYS = `
belt-took: +has credited {name} after taking the belt at {track} | winning the belt is one thing, keeping it will be the hard part | taking the belt off {name} came as no surprise to them | everyone now knows who they have to beat
belt-took-2: {name} made them earn the belt | patience and a clean race won them the belt | sticking to their own plan is what won them the belt | the better driver on the day won
belt-took-3: anyone who wants a fair fight for the belt is welcome | they expect {name} to come back for the belt | they don't mind who comes for the belt first | they have no plans to give the belt back
belt-kept: {name} made them work for it as they held on to the belt | defending the belt isn't getting any easier | they were confident of keeping the belt all along | they have yet to see anyone who can take the belt off them
belt-kept-2: defending the belt adds a little pressure, but makes the races more fun | they drive the same race with or without the belt on the line | they drive better when something is at stake | the pressure is on whoever has to beat them
belt-kept-3: they would happily race {name} for the belt again | they expect {name} to come back stronger | they had {name} under control in their call-out | {name} can come back when they're quicker
belt-lost: {name} was the better driver and deserves the belt | losing the belt hurts, but they will be back | they want a rematch with {name} soon | the belt is only on loan to {name}
belt-lost-2: {name} simply did a better job | they weren't at their best as the belt changed hands | the belt got away from them at {track} | losing the belt was one bad day
belt-lost-3: a rematch with {name} is {name}'s to decide | a rematch will come, but they need to find more pace first | they definitely want a rematch with {name} | {name} had better say yes to a rematch
call-won: {name} is very tough to beat | doing their homework paid off against {name} | they were sure of their pace before the call-out with {name} | {name} might think twice next time
call-won-2: all they wanted against {name} was a fair race | they knew where {name} was the whole time | having a target gave them something extra | being called out made them quicker
call-won-3: they would race {name} again any time | the next one against {name} would be closer | they would expect the same result in a rematch with {name} | they would race {name} again, but aren't sure {name} would
call-won-4: very little separated them and {name} | fewer mistakes decided it against {name} | they were stronger than {name} when it mattered | they simply had more pace than {name}
call-lost: {name} did a better job in their call-out | they weren't quick enough to beat {name}, and will go away and work on it | their call-out with {name} didn't show their real pace | they won't let {name} beat them twice
call-lost-2: they learned a lot from racing {name} | you can't win every call-out, but you should still show up | they would take {name} on again tomorrow | the only thing they regret is the result
call-lost-3: {name} deserved to win their call-out | consistency was the difference against {name} | it was closer with {name} than the result suggests | {name} needed a good day to beat them
call-lost-4: they shook hands with {name} and are happy to leave it there | they are sure to meet {name} again on track | there is more to come between them and {name} | things with {name} have only just started
belt-idle: they would have liked to race for the belt at {track} | a belt should be fought for | they would rather defend the belt than hold on to it unchallenged | their rivals are choosing their moment to come for the belt
belt-idle-2: anyone who fancies a go at the belt is welcome | they expect the next challenge to come from someone close to them in the championship | whoever thinks they're quicker should come for the belt | they want the best driver on the grid to come for the belt
belt-idle-3: they will keep the belt for as long as they deserve it | nobody keeps the belt forever | they plan on holding on to the belt for a good while | they intend to keep the belt until the end of the season
first-win: +has dedicated their first win of the season to the team | a first win of the season has been a long time coming | they always knew a win was possible | they came here to win races, and people can now see why
first-win-2: they didn't believe in the win until they saw the flag | they tried hard not to think about winning | the car felt right from early on at {track} | they arrived at {track} to win
first-win-3: +has thanked the team and the rest of the field for a fair race | +has thanked those who stood by them when it was harder | the team gave them the tools to win at {track} | they never doubted they had a win in them
first-win-4: they will stay humble after winning at {track} | the win at {track} gives them confidence, but the next race starts from zero | winning at {track} does change what they expect from this season | winning at {track} should change what everyone else expects
win-again: a car they can trust is behind their run of wins | lots of small things are behind back-to-back wins | they are in a really good place after back-to-back wins | they are driving better than they ever have
win-again-2: everyone behind them wants to stop a third win in a row | the margins are smaller than people think | they have the pace and the momentum to make it three in a row | they would put their name down for a third win now
win-again-3: +has played down talk of being the one to beat | they may be the one to beat right now, but it can change in a week | it's hard to argue they aren't the one to beat | they have thought of themselves as the one to beat for a while
win: it's much closer at the front than it looks | they will keep taking it one race at a time after winning at {track} | they are very hard to beat when they get everything right | anyone who wants to win has to get past them
win-2: time away from the top step made them appreciate how hard winning is | winning again is the reason they put in the hours | they never felt far away from winning | the top step is where they belong
win-3: preparation won them the race at {track} | staying out of trouble won them the race at {track} | the first half of the race decided it at {track} | nobody had an answer to their pace at {track}
win-4: every win is special | this win was harder than the last one | this was a more complete win than their last | they could get used to winning
win-5: they were pushed the whole way to victory at {track} | winning is never easy, and only looks that way from outside | hard work was behind a controlled win at {track} | winning can be easy when they're on form
first-podium: their first podium of the season is down to everyone in the team | there is still more to find after their first podium of the season | they belong on the podium | the podium is where they should be every week
first-podium-2: +has admitted they didn't see a podium coming at {track} | they had hoped for a podium at {track} | a podium was always possible at {track} | they are only surprised it took this long to reach the podium
first-podium-3: they want to enjoy their first podium before thinking about a win | they need a few more steps before they can win | winning is now the target | they didn't come this far for a small trophy
podium-run: a strong team is behind their run of podiums | consistency is behind their run of podiums | they are getting the most out of the car every time | they are simply one of the best out there
podium-run-2: they aren't frustrated by podiums without a win | their podium points will count just as much in the end | they know there's a win in them | they aren't here to collect second and third places
podium-run-3: they need to learn from the winner | a couple of tenths and a bit of luck are all that's missing for a win | they will win if things fall their way once | their turn on the top step is coming
podium: the ones ahead were simply better at {track} | they will take good championship points from {track} | they had the pace to win at {track} | they want to win, and a podium doesn't do it for them
podium-2: the team needed the podium at {track} as much as they did | the podium at {track} settles things down | they always knew they'd be back on the podium | their rivals know they are back
podium-3: a clean start set up their podium at {track} | keeping calm in traffic earned them a podium at {track} | they went for it once the podium was on at {track} | they were quick from start to finish at {track}
podium-4: they had nothing left in hand at {track} | pushing for more wasn't worth the risk at {track} | they had to be sensible at the end at {track} | they had more in hand at {track} and will use it next time
fourth: the three ahead of them earned the podium at {track} | fourth at {track} is still a strong result | the podium was right there at {track} | they were quicker than fourth at {track}
fourth-2: there isn't much they would do differently after finishing fourth | a few small moments cost them the podium at {track} | they left it too late to go for the podium at {track} | next time the podium place is theirs
fourth-3: they will never complain about fourth in this field | fourth leaves a small feeling of what if | they should have been on the podium at {track} | they don't race for fourth
dnf-again: the team is making it easy to stay positive | all they can do is focus on the next race | the pace hasn't gone anywhere | their bad luck will run out
dnf-again-2: they owe everyone a clean race | they just need a finish to build on | one normal weekend is all they need | one race without trouble will remind people who they are
dnf-again-3: early exits hurt the team most | there's still time to make up the lost points | they would be much higher up without the early exits | the early exits are giving others a chance, but it won't last
dnf: +has apologised to the team after an early exit at {track} | they will reset and go again after {track} | they had a lot more to show at {track} | a few rivals were probably relieved to see them out at {track}
dnf-2: racing is still a privilege after an early exit at {track} | it takes an evening to get over a race like {track} | they will use {track} as motivation | they know what they can do, with or without a result
dnf-3: watching the end of the race at {track} was difficult, but the racing was good | it wasn't nice to watch the end of the race at {track} | they should have been out there at the end at {track} | they saw nothing at {track} they couldn't have beaten
dnf-4: they need to give the team more in return | even short races teach you something | they were competitive while it lasted at {track} | it takes a bad day to stop them
dnf-5: hard work is the way to bounce back from {track} | they will look at what happened at {track}, learn, and move on | going quicker next time is the best answer to {track} | winning is the way to bounce back from {track}
first-points: their first points of the season are huge for the whole team | their first points of the season are a relief | they always knew the points would come | they didn't come here for one good Saturday
first-points-2: they are mostly happy for the people around them after scoring points | a weight has come off their shoulders | they never doubted the points would come | the weight is on the others now
first-points-3: good advice helped them to their first points | keeping it simple paid off at {track} | the result finally matched the pace at {track} | everyone got to see their pace at {track}
climb: the team did a brilliant job to turn things around at {track} | hard work since the last round has paid off | {place} at {track} is where they should have been all along | people were quick to write them off
climb-2: {track} was a nice reward for the team | their last result wasn't good enough | the last result wasn't a fair picture of them | they needed people to stop asking about the last race
climb-3: they still have a lot to learn after finishing {place} | {place} is a fair picture of where they are | there's more to come after finishing {place} at {track} | their real level is higher than {place}
drop: they owe the team a better race after {track} | they will look at a difficult day and move on | one bad race doesn't change what they can do | they will answer the doubters on track
drop-2: they didn't do a good enough job at {track} | they have no explanation for {track} yet | {track} just wasn't their track | even good drivers have an off day
drop-3: they are disappointed for the team and expect to bounce back | they just need to find the reason behind {track} | they aren't worried at all after {track} | the others should enjoy it while it lasts
best: they are grateful for the help behind their best result of the season | they keep moving in the right direction | {place} won't be their best result for long | they are only getting started
best-2: racing good drivers pushed them to their best result of the season | doing the simple things well brought their best result of the season | their best result of the season had been coming | they put a lot into their best result of the season
best-3: doing it again will be harder than doing it once | there's no need to rush after their best result of the season | the podium is their next target | there's no point aiming lower than the top step
sprint-up: the team turned things around between the sprints | a small change between the sprints helped a lot | they found their rhythm in the second sprint | they worked out how the others drive, and drove past them
sprint-up-2: you have to take the good sprints with the bad | the truth lies somewhere between their two sprints | the second sprint is how it should look | the first sprint was a warm-up
sprint-up-3: listening to the team keeps them calm between sprints | a deep breath and a quick look back is how they reset between sprints | they simply forget the first sprint | being annoyed turned out to be good for them
sprint-down: others raised their game in the second sprint | they lost their way a little in the second sprint | it got messy in the second sprint | the first sprint was the real them
sprint-down-2: one sprint made them smile and the other makes them work | the second sprint is the one that stays with them | the first sprint shows what they can do | everyone else should think about their first sprint
sprint-down-3: the second sprint taught them to stay humble | they need to be good for the whole night | they need to be tougher when it gets busy | people are desperate to beat them
sprint-good: the team gave them a great car twice at {track} | points in both sprints made it a very solid night | there was a bit more in it at {track} | the perfect night would be winning both sprints
sprint-good-2: clean racing pleased them most at {track} | two points finishes in one night can't be luck | they had the pace in both sprints at {track} | nobody had an answer to them in either sprint
sprint-good-3: more racing is good for everyone | sprint weekends are intense, but going well for them | sprint weekends suit them | short races suit them because there's no time to hide
points: they are happy with good points and clean racing at {track} | there's still a step to find after scoring at {track} | they can do better than {place} | {place} is well short of where they should be
points-2: fair battles were the best part of their race at {track} | bringing it home at {track} wasn't easy | their pace in clear air looked very good at {track} | overtaking was the best part of their race at {track}
points-3: the cars ahead were simply quicker at {track} | {place} was close to the most they could get at {track} | they didn't show all of their pace at {track} | {place} was nowhere near the most they could get
points-4: they are learning from the drivers already on the podium | it will take a bit more in every area to reach the podium | they are one clean start away from a podium fight | they only need to start near the front to reach the podium
points-5: they can still do better after scoring at {track} | {track} was a seven out of ten | {track} was an eight out of ten | {track} was a ten out of ten, whatever the result says
points-6: the level of the grid keeps going up | the winner always does something right | they were happy with their own race at {track} | their own drive was the most impressive at {track}
eleventh: missing out on a point by one place is part of racing | one place from a point hurts, but shows they're close | they were good enough for more than eleventh at {track} | they don't race for one point
eleventh-2: tenth place went to a driver who did a better job | small mistakes cost them a point at {track} | they should have taken the last point at {track} | they will take that last point back next time
eleventh-3: just missing the points makes for a good kind of hunger | they want to put eleventh at {track} right | they should be well inside the top ten | their next race will look very different
outside: it's up to them to improve | they need a cleaner weekend to reach the points | they are quicker than the result at {track} shows | one clean race will put them in the points
outside-2: they kept going at {track} for the people around them | you always race someone, whatever the position | they can do much better than {track} | pride kept them going at {track}
outside-3: they have work to do after seeing how quick the others are | being stuck in traffic hid their pace at {track} | there was more in the car at {track} | others are celebrating places that should be theirs
outside-4: they learned from some good, fair fights at {track} | they know more than they did before {track} | their pace was better than {place} at {track} | nobody sees them coming now
outside-5: they are working on themselves first after {track} | they lose too much at the start and on the first laps | putting a whole race together is what they need to work on | {track} should be the last time they're outside the points
outside-6: they are just happy to be racing with this group | you have to trust the work when results aren't there | it's hard to stay patient when you know what you're capable of | they expect better, and will get it
one-two: they and {name} both wanted a one-two for the team | days like a one-two at {track} are rare | a one-two shows what the team can do on form | a one-two tells everyone who the best team is
one-two-2: everyone in the team works incredibly hard | {team} are doing a lot of things right | {team} should be fighting for everything this season | the other teams have a problem
mate-double: a double points finish means more than their own result | scoring with both cars is what the team asks of itself every week | they are glad to see both cars score, but want to be the one in front | they look at their own result before the team's
mate-double-2: they share everything with {name} | comparing notes with {name} saves them both a lot of time | they and {name} push each other to go quicker | they set the pace and {name} tries to follow
mate-double-3: {team} will go as far as their drivers go together | things look promising for {team} | {team} can go a long way with both cars scoring | {team} can go all the way
mate-ahead: +has refused to be drawn on who leads the team | things simply went their way against {name} at {track} | the results can speak for themselves on who leads the team | everyone can see who is leading the team
mate-ahead-2: a good day for both cars matters more than beating {name} | every driver looks at the other car first | beating {name} is the only fair comparison there is | there are no excuses in the same car as {name}
mate-ahead-3: having {name} as a team mate is a pleasure | they and {name} are honest with each other | having {name} in the other car keeps them sharp | having {name} in the other car is a useful reminder of how quick they are
mate-ahead-4: {name} could easily have finished ahead at {track} | a cleaner race was all that separated them from {name} | they were stronger than {name} over the long run at {track} | they were quicker than {name} everywhere at {track}
mate-behind: {name} did a great job at {track} | they will be closer to {name} next time | they back themselves against {name} over a season | {track} doesn't change who the quicker driver is
mate-behind-2: they have plenty of questions for {name} after {track} | they will compare their race with {name}'s | they can learn a few details from {name} | {name} won't finish in front of them often
mate-behind-3: they and {name} are team mates first | any driver is a little bothered by a team mate finishing ahead | seeing {name} ahead makes them work harder | they aren't here to follow anyone
mate-behind-4: they just want to do better themselves rather than hit back at {name} | the gap to {name} wasn't that big | they can be quicker than {name} from the start | they will be back in front of {name}
mate-score-up: {name} can turn things around at any time | nothing is settled with {name} until the last race | they want to keep their good record against {name} going | the battle with {name} was settled a while ago
mate-score-up-2: they will help {name} where they can | having {name} closer would help them both | they are enjoying being ahead of {name} | {name} is welcome to try and catch them
mate-score-up-3: there is no number one driver in the team | it's up to the team to name a number one driver | their results make a good case for being number one in the team | they are the number one driver in the team
mate-score-down: {name} has been excellent this season | they know where they're losing out to {name} | there's still time to turn things around against {name} | they will start reminding people who they are at the next race
mate-score-down-2: {name} is one of the best team mates they could have | {name} sets a high bar | they haven't shown everything against {name} yet | the season will show who the hardest team mate is
mate-score-down-3: {name} has been the quicker of the two so far | it's up to them to change the results against {name} | it's a long season when asked about {name}'s advantage | people should keep watching them and {name}
rival-front: they have a lot of time for {name} | they and {name} keep finding each other on track | they are tired of looking at the back of {name}'s car | {name} should enjoy being in front while it lasts
rival-front-2: it will take a better race to get past {name} | they and {name} are very evenly matched | one good chance to pass {name} is all they need | they have worked out where {name} is weak
rival-front-3: they notice {name} because they're always in the same place | they are learning how {name} races | {name} is their target at the moment | {name} will be looking for them soon enough
rival-behind: {name} always races fairly | they keep an eye on the mirrors when {name} is behind | they know they can hold {name} off | {name} can follow as long as they like, but getting past is something else
rival-behind-2: races against {name} are the ones you remember | racing {name} is hard work, but mostly fun | they enjoy racing {name} more when they finish ahead | they aren't sure {name} enjoys their battles as much
champion: the championship belongs to everyone who helped them | winning the championship hasn't sunk in yet | they earned the championship with hard work | the best driver won the championship
champion-2: good fights with great drivers made them champion | the difficult days will stay with them most | they knew at one point that nobody was going to catch them | they plan on winning another championship next season
finale: they will remember the season with a smile | they learned a lot this season | this season showed what they can do | next season will be their big one
finale-2: they want to give the team more to celebrate next season | they need more consistency next season | they should be higher in the table next season | it's time their name was at the top
finale-3: the atmosphere was the best part of the season | they are proud of how they kept going this season | showing their real pace was the best part of the season | their best moment is yet to come
leads-close: {name} deserves to be in the title fight | they keep an eye on {name}, but look at their own races | they would rather lead {name} than chase | {name} has to beat them for the title
leads-close-2: clean driving is how they plan to stay ahead of {name} | titles are won on the bad days | they want to beat {name} on track and leave nothing to the sums | winning is the only plan they have to stay ahead of {name}
leads-close-3: many drivers can still win the title | it's starting to look like a two-way fight with {name} | they like their chances in a two-way fight with {name} | it's a two-way title fight if {name} can keep up
leads: there's a long way to go in the title fight | they try not to look at the table | they lead the championship for a reason | the title is theirs to lose
leads-2: leading the championship is an honour | they think more about finishing as championship leader | leading the championship feels right | leading the championship feels normal
leads-3: respect for everyone behind them helps them stay on top | being prepared every time keeps them on top | belief keeps them at the top of the table | being the best is all it takes to stay on top
leads-4: they give rivals more room as championship leader | you don't need to win every fight as championship leader | attacking got them to the top of the table and they won't stop now | it's the others who race differently now
above: it will take their best to catch {name} | catching {name} is possible if they stay consistent | they have the pace to catch {name} | {name} should be checking the mirrors
above-2: they would rather look at their own driving than the gap to {name} | they try not to think about the gap to {name} in the car | they want {name}'s place in the championship | the gap to {name} will be gone soon
above-3: finishing ahead of {name} would mean a lot because they rate {name} highly | finishing ahead of {name} would be a sign they've improved | finishing ahead of {name} is the least they expect of themselves | finishing ahead of {name} would be as it should be
above-4: {name} doesn't make many mistakes | scoring every week is how they'll catch {name} | they want to catch {name} at the next race | they can make up points on {name} at any track
chased: having {name} close behind is healthy | a little pressure from {name} keeps them honest | they are too busy looking ahead to worry about {name} | {name} is behind them for a reason
chased-2: they need to improve as quickly as {name} does | finishing races is half the job of staying ahead of {name} | they plan to beat {name} on track | being quicker will keep them ahead of {name}
chased-3: {name} is more of a colleague than a rival | the table makes {name} a rival | they intend to win the fight with {name} | they are fighting drivers further up than {name}
run: a great team is behind their run of top tens | keeping it clean is behind their run of top tens | they are driving really well at the moment | they are one of the best drivers out there
run-2: they still get nervous before every race | the nerves go once the race starts | they trust what they're doing | they leave the nerves to the people around them
run-3: they don't take a single top ten for granted | you start again every week, whatever your form | the podium is the next step after their run of top tens | top tens are normal for them
no-points: they are learning from everyone while waiting for their first points | the first points will come | their first points are only a matter of time | it won't be a single point when it comes
no-points-2: their first points are closer thanks to a lot of help | the points are close enough to keep pushing | one clean race will bring their first points | they are close enough to the points for others to worry
no-points-3: a first point would be for the team | a first point would show the work pays off | a first point would only prove something they already know | their first point will be the first of many
opener: this season will be a joy with drivers like these | one race never tells the full story | they can be a factor this season | the others will have to deal with them this season
opener-2: getting better every week is their goal for the season | scoring regularly is their goal for the season | they want to fight near the front this season | the title is their goal for the season
opener-3: they missed the people as much as the driving | it takes a lap or two before it all comes back | they have been waiting for this season to start | it feels like they never left
first-race: everyone made them feel welcome at {track} | there was a lot to take in at {track} | they showed at {track} that they belong here | people now know their name after {track}
first-race-2: they were surprised by how friendly and fair the grid is | every mistake gets punished at this level | they felt at home quickly | nothing about this field surprised them
first-race-3: they want to repay the team for their chance | they want to improve with every race | they aren't here just to take part | they want everyone to wish they had joined sooner
new-team: {team} welcomed them with open arms | getting used to new people and habits will take a little time | they and {team} are a strong match | {team} will soon see why they signed them
new-team-2: they are lucky to be at {team} | {team} have given them a fresh start | {team} are giving them a real chance to show what they can do | {team} know what they have in them
new-team-3: {team} are making it easy to settle in | they need a race or two to settle in at {team} | they already feel comfortable at {team} | they have already settled in at {team}
old-ahead: they still have friends at {team} | beating their old team {team} is a little special | they wanted to show {team} something | they hope {team} were watching
old-ahead-2: they hope {team} were happy for them | {team} will want to be ahead next time | {team} will remember how quick they are | {team} may feel they made a mistake
old-ahead-3: they give {team} the same respect as everyone else | they still notice {team}'s colours on track | racing {team} means something to them | they do race harder against {team}
old-behind: {team} deserved to finish ahead at {track} | they would rather have been the one ahead of {team} | they will use finishing behind {team} as motivation | finishing behind {team} stings
old-behind-2: they will always be thankful to {team} | you sometimes think about a move, then get back to work | they know where they're going after leaving {team} | people should judge their move at the end of the season
settling: {team} have been wonderful to them | they and {team} are still finding their way | they are moving forward at {team} | they expected to be quick at {team}, and are
settling-2: {team} already feels like home | settling in at {team} takes some time | {team} see that they want to win | making friends at {team} is a bonus
back: they are thankful their seat was still there | watching isn't the same as racing | they came back with a point to prove | the race missed them more than they missed the race
back-2: racing at {track} was like coming home | they were a little rusty at first at {track} | they picked it up again straight away at {track} | it was like they had never been away
back-3: the team helped them back up to speed | it takes a few laps to trust yourself again | getting back up to speed was easier than expected | you don't forget how to be quick
reserve: they are grateful for the trust {team} put in them | reserves do their laps like everyone else and hope to be needed | they knew their chance at {team} would come | they prepare as if the seat is theirs
reserve-2: they would love a full-time seat, but respect those who have one | they will take every chance they're given | they showed at {track} that they're ready for more | somebody should be asking about them after {track}
reserve-3: they wanted to show {team} they can be counted on | they wanted to do a solid job for {team} | they are quick enough for a full-time seat | they wanted to show {team} what they're missing
both: two teams looked after them as they raced in both leagues | racing in both leagues takes some discipline | one race a night isn't enough for them | one league wasn't enough to keep them busy
both-2: there are excellent drivers in both leagues | the two leagues are hard to compare | they felt strong in both leagues | people should ask the drivers who had to race them twice
both-3: racing twice in a night means learning from twice as many people | racing twice helps you know the track, but makes you tired | they are fully warmed up by the second race | racing them twice hurts the others
rumour: +has declined to comment on links with {team} | there's always talk at this time of the season | it's nice to be wanted, amid links with {team} | good drivers get linked with teams
rumour-2: they owe their team their full attention amid links with {team} | links with {team} were forgotten once the lights went out | talk about {team} gave them a boost | they can drive and be in demand at the same time
rumour-3: they still have a job to do when asked about {team} | good people and a clear plan would matter in any move | they are ready for a car that can win | they want a team that builds around them
signed: they can focus on racing with their future settled | having a deal for next season is one thing less to think about | they and {team} can start planning something big | the deal helps {team} most of all
signed-2: the people made {team} the right choice | they and {team} want the same things | they and {team} can win together | {team} understand how good they are
signed-3: people can expect hard work and fair racing from them and {team} | they expect progress with {team} next season | people can expect more than they think next season | they didn't sign for {team} to finish tenth
unsigned: they want to finish this season properly before thinking about the next | good races are the best way to earn a deal | their results will be noticed | teams should worry about someone else signing them first
unsigned-2: they want a place where they can help next season | they want a stable team next season | they want to fight at the front next season | teams that want to win know where to find them
unsigned-3: a new deal isn't on their mind while they are racing | everyone is driving for their seat at this point | showing what they can do should be enough to earn a seat | teams have a last chance to sign them
break: they will spend the break with friends and family | rest comes first during the break | they will spend the break practising | their rivals will need the practice before {next}
break-2: everyone has earned a break | it's a good moment to look back and reset | they would rather keep racing than have a break | the break comes at a good time for those chasing them
break-3: they want to help the team more after the break | they need to work on their consistency after the break | they want to turn good pace into big results after the break | they want to win by more after the break
next: they want a clean race and a good fight at {next} | good preparation will decide how {next} goes | they are going to {next} to fight at the front | they are going to {next} to win
next-2: they are looking forward to {next} | they have some ideas to try at {next} | {next} suits them | their rivals won't be happy to see them at {next}
next-3: fair racing will be the key at {next} | staying out of trouble will be the key at {next} | bravery at the right moment will decide {next} | the key at {next} will be finding a way to beat them
next-4: they are asking others for advice ahead of {next} | lots of laps and some homework will get them ready for {next} | they will be ready for {next} | a few laps will be enough to prepare for {next}
next-5: a clean finish at {next} would be a good result | solid points are the aim at {next} | they want a result at {next} that shows where they should be | only a win will do at {next}
season: the team has given them everything they need this season | they are moving in the right direction after ups and downs | they have shown what they can do this season | they have surprised a lot of people this season
season-2: good teachers have made them a better driver this season | they still have work to do in some areas | it's easy to see how much they've improved | they were good at the start of the season too
season-3: they would like to do one of the close races again | they would like to fix their mistakes from earlier in the season | one race this season got away from them | there isn't a race this season they would do again
season-4: the people are the best thing about this league | the competition keeps getting closer | they enjoy testing themselves against good drivers | finishing ahead of the others is what they enjoy most
season-5: they want to be known as a fair driver | they want to be known as a reliable driver | they want to be known as a driver who never gives up a place easily | they want to be the one everybody has to beat
charge: fair drivers let them race their way through the field | keeping their heads brought them forward at {track} | both they and the car were quick at {track} | they drove past everyone they saw at {track}
charge-2: they enjoyed coming through the field at {track} | they would rather start further up | coming through the field is when they're at their best | they felt like they could pass anyone at {track}
charge-3: they are happy with how {track} went | a better start could have meant a podium fight | a better start would have meant a much bigger result | nobody would have seen them again with a better start
pole-win: pole and the win at {track} belong to the whole team | it won't always be like it was at {track} | they got everything right at {track} | they came to {track} to win
pole-win-2: the drivers behind never let them relax at {track} | leading from the front means only racing yourself | they felt in control at {track} | leading isn't hard when you're the quickest
pole-lost: somebody did a better job after they started on pole | they didn't have the same pace in the race at {track} | they were quick enough to win at {track} | {track} was their race to win
pole-lost-2: they can only respect the winner at {track} | losing from pole goes round in your head | {track} was their race | losing from pole is bad news for everyone at the next one
pole-lost-3: pole at {track} still counts for the team | pole shows the speed is there | pole shows they're the ones to watch | pole at {track} was a warning
slid: they made {track} hard for themselves | they lost ground early at {track} and never got it back | they were better than the result at {track} | people shouldn't get used to a race like {track}
slid-2: they want to do right by the team after {track} | race pace is what they need to work on | qualifying showed how quick they are | they won't give anybody a chance next time
slid-3: those who passed them earned their places | you try to hold on and save what you can | they should have been ahead of those who passed them | they will be taking every one of those places back
@boss
took: +wants to listen to everyone at {team} before changing anything | +wants to build on what {other} left at {team} | changes are coming quickly at {team} | anything that gets in the way of results at {team} will go
took-2: they won't forget what {other} did for {team} | they and {other} are different people | they will do the job at {team} their own way | they want to do better than {other}
took-3: +has told their drivers that their door is open | everyone at {team} starts with a clean sheet | +has told their drivers that they expect commitment | +has told their drivers that no seat is owed to the past
took-4: they took the {team} job because they care about the people | there's more in {team} than people have seen | they are the right person for the {team} job | {team} have to learn how to win again
took-5: {team} belong to everybody | people can judge them at {team} at the end of the season | people will notice a difference at {team} within a few rounds | they started on day one at {team}, and whoever keeps up can stay
returned: they missed the people at {team} | there was still work to do at {team} | they know better than anyone what {team} need | {team} need somebody who dares to decide
returned-2: +has thanked {other} for looking after {team} | {team} had learned a few things under {other} | they found plenty of work on their return to {team} | they would have done a lot differently at {team}
returned-3: they listen more in their second spell at {team} | they are trying to look further ahead this time | they decide faster this time | they have less patience this time
first: everyone helped them through their first round in charge of {team} | they learned more in one night than in a week of planning | they saw what they wanted to see in their first round in charge of {team} | they now know who they can build on at {team}
first-2: having to watch is the hardest part of the job | getting everyone in the right place at the right time is the hardest part of the job | they would like everything to go faster at {team} | you have to be clear with people to run a team
drives: the team comes before their own driving | they are the boss in the week and a driver on Saturday | they ask nothing of others that they don't do themselves | winning comes first, whether as boss or as driver
drives-2: they ask others to judge their own driving | they look at the same numbers for themselves as for everyone else | they know when they were good and when they weren't | their own seat is up for discussion if somebody quicker comes along
ex-good: they are happy for {name} | they always knew what {name} could do | {name}'s result at {track} was just one race | they know what {name} can do, and why it ended at {mine}
ex-good-2: {mine} may have let a good one get away in {name} | letting {name} go was right at the time, but can still hurt a little | they would let {name} go again | they will only worry about losing {name} if it happens every week
ex-good-3: they wish {name} had shown this at {mine} | a driver like {name} sometimes needs a new place | {name} had the chance at {mine} | {name} had every chance at {mine}
ex-good-4: {name} earned their result at {track} | {name} shouldn't make a habit of it against {mine} | {mine} have a race to win back from {name} | +has asked where {name}'s pace was at {mine}
ex-bad: {name} will be back | you don't wish a race like that on anyone | {name}'s results aren't their concern any more | {mine} made the right call on {name}
ex-bad-2: one result says very little about {name} | {name} should be given time at a new team | {mine} gave {name} more than people realise | the results can answer whether {name} is struggling
ex-bad-3: the door at {mine} is always open for {name} | you can never say never about {name} coming back | {mine} have moved on from {name} | {mine} won't be taking {name} back
ex-high: you always miss good people like {name} | they sometimes miss {name}, but are happy with their drivers | looking back at {name} doesn't score points | they miss {name}'s pace, and nothing more
ex-high-2: {other} have done a great job with {name} | timing is behind {name}'s form at {other} | {mine} had already seen what {name} can do | {name} and {other} don't have a trophy yet
ex-high-3: {name}'s season is all their own work | {mine} and {name} taught each other a lot | {name} learned a good deal at {mine} | somebody had to teach {name}
ex-low: they hope it comes good for {name} | it's hard to say whether {name} left too soon | {name} knows whether they left {mine} too soon | {name} left {mine} too soon
ex-low-2: {name} is better than their place in the championship | {name}'s position shows how hard this league is | {name}'s position in the championship isn't really a surprise | {name}'s position is why somebody else has the seat at {mine}
released: letting {name} go wasn't easy | parting with {name} was right for both sides | {mine} needed more than they were getting from {name} | {mine} have a standard, and drivers who don't meet it make room
released-2: {name} couldn't be blamed for how things ended at {mine} | {mine} and {name} wanted to go in different directions | results decided {name}'s future at {mine} | speed was what they were missing with {name}
released-3: the door isn't closed for {name} | +has wished {name} good luck after they left {mine} | letting {name} go was nothing personal | {name} can prove them wrong somewhere else
gone: they respect {name}'s decision to leave {mine} | {mine} were prepared for {name} leaving | they would have liked more time, but {mine} will move on quickly | nobody is bigger than {mine}
gone-2: losing {name} is a big loss for {mine} | {mine} will miss {name}, but have good people | {name}'s seat will be filled | there's plenty of interest in {name}'s seat
gone-3: {mine} will look after each other after {name}'s exit | the work goes on at {mine} without {name} | {name}'s exit is a chance for somebody to step up | they only want people who want to be at {mine}
signed: they chose the person first in signing {name} | {name} has the mix of pace and attitude {mine} were after | {name} will help {mine} move up | {name} was the best driver they could get
signed-2: {name} will get as much time as they need at {mine} | {name} will get a few races to settle in | the season is too short for {name} to take long settling in | {name} has to deliver from the first race
signed-3: +wants {name} to enjoy it and learn at {mine} | they expect clean races and steady progress from {name} | they signed {name} to score points regularly | +wants {name} to beat the driver in the other car
signed-4: {name} fits in well at {mine} | {mine} wanted {name}, and it worked out | the work starts now for {name} at {mine} | {name} at {mine} is bad news for everyone else
ahead: {name} was signed early so everyone knows where they stand | {mine} saw no reason to wait with signing {name} | good drivers go quickly, which is why they signed {name} early | they took {name} before anyone else did
ahead-2: {name} brings a great attitude to {mine} | {name} brings the experience and pace {mine} need | {name} will be a real step forward for {mine} | {name} was signed to bring wins
ahead-3: they spoke to their current drivers before signing {name} | signing {name} shows {mine} are serious about next season | signing {name} brings healthy competition to {mine} | every seat at {mine} has to be earned
ahead-4: {name} will fit in well at {mine} | {mine} wanted {name}, and {name} wanted {mine} | {mine} are a better team with {name} in the car | everyone else has a problem next season, now that {mine} have {name}
leaving: they are happy for {name} and sad for {mine} | a driver like {name} has to think about the future | they would have liked to keep {name}, but are looking at who comes next | whoever wants to be somewhere else should be somewhere else
leaving-2: they very much wanted to keep {name}, but respect the choice | they wanted to keep {name}, but you can't hold on to everyone | {name} knew what {mine} could offer and chose something else | they want drivers who want {mine}
leaving-3: {name} is one of them until the last lap | {mine} all want to finish the season well with {name} | they expect the same effort from {name} until the end of the season | the plans for next season are for the people who will still be at {mine}
stays: keeping {name} was the easiest decision they had | they know what they have in {name} | keeping {name} was easy once they agreed on what comes next | {name} knows what they expect
stays-2: they want the same {name} next season, with a little more luck | they think there's another step forward in {name} | they want {name} to lead {mine} from the front | they want {name} to win next season
stays-3: they never needed to ask whether others wanted {name} | they would be surprised if other teams hadn't noticed {name} | other teams can ask about {name}, but the deal is signed | other teams were too late for {name}
cold: they would rather have a driver who speaks up | they will talk to {name} in private | the team has the final say over {name} | drivers drive, and they run the team
cold-2: they understand what {name} said and will sort it out together | they would have liked to hear it from {name} first | they expect {name} to say it inside the team next time | {name} should let the results do the talking
linked: links between {name} and {other} are flattering | they aren't worried about {name} being linked with {other} | they would rather read about results than rumours | they won't stand in {name}'s way
linked-2: {name} matters a lot to {mine} | {mine} want to keep {name} | keeping {name} has to come from both sides | they don't beg anybody to drive for {mine}
linked-3: {other} have good taste in wanting {name} | there are rules on approaching drivers, and everybody knows them | {other} should look after their own team | {other} can have {name} when {mine} say so
open: they have an honest relationship with {name} | {name} being open to offers wasn't a complete surprise | they would have preferred a phone call from {name} | they can look around too if {name} does
open-2: they still see a future with {name} | listening to offers isn't the same as leaving | the future is up to {name} now | their future is with drivers who want to be at {mine}
warm: {name}'s words say something about everyone at {mine} | the respect between them and {name} goes both ways | {name}'s words are nice, but points are nicer | {mine} are a good place to be a driver
warm-2: listening to each other is why {name} is happy at {mine} | clear agreements and trust are why {name} is happy at {mine} | {mine} win and lose together | picking the right people saves a lot of trouble
win: they are proud of everyone at {mine} after {name}'s win | {name}'s win rewards work that nobody sees | {name}'s win shows where {mine} belong | {mine} now have to do it again
win-2: the win at {track} belongs to everyone at {mine} | {name} drove superbly at {track} | {name} did what a top driver does | they deserve some credit for putting {name} in the car
win-3: {mine} will enjoy the win, then get back to work | {mine} will go to {next} with more belief | {mine} aren't here for one win | one win impresses nobody
podium: {name} deserved a podium at {track} | everyone did a good job for {name}'s podium at {track} | they are happy with the podium, but look at the steps above it | a podium isn't the trophy they want
podium-2: they are thankful for the podium at {track} | {mine} knew a podium was possible at {track} | {mine} have the drivers for podiums | they expect a podium every week
double: team results like {track} are the ones they like best | two cars in the points at {track} is exactly what they want | both cars should be scoring every week | both cars in the points is the minimum
double-2: they won't choose between their drivers after {track} | both of their drivers were good at {track} | the driver in front impressed them more at {track} | their drivers know who impressed them more at {track}
out: they won't point at anyone after {track} | {mine} will go through {track} calmly | they want answers this week after {track} | they want to see two cars at the finish
out-2: they trust their drivers after {track} | their drivers felt bad enough after {track} | {track} can't happen twice | what was said after {track} stays between them and their drivers
dry: they can see how hard everyone at {mine} is working | {mine} know why they aren't scoring | they are worried enough to look at everything at {mine} | they will change something if nothing changes at {mine}
dry-2: they have full faith in their drivers | their drivers need one good result | their drivers have to show it now | their drivers have two rounds to turn things around
dry-3: staying calm will bring {mine} their next points | clean races will bring {mine} their next points | {mine} have to want it more than they did at {track} | {mine} need a driver who is ready to take points
even: they respect how {mine} handled {track} | {mine} will take the good moments from {track} with them | {mine} left something on the table at {track} | {track} wasn't good enough for {mine}
even-2: {track} showed that {mine} stick together | {mine} are closer than the results say | {mine} need to be sharper after {track} | {track} showed them who they can rely on
safe: {name} has their full support | {name}'s seat is safe | +has declined to discuss {name}'s seat | no seat is safe at {mine}
safe-2: {name} will stay in the car | the seat is {name}'s, and the pace will come | they would like to see more from {name} | {name} knows they aren't happy with what they've seen
safe-3: {name} is staying | +has given their word that {name} won't lose the seat | every driver should worry a little about their seat | they would be worried if they were {name}
looking: {mine} aren't looking for a driver right now | {mine} are quietly looking for a driver for next season | quick drivers who are free next season should get in touch | {mine} want the best driver on the market for next season
looking-2: {mine}'s own drivers get the first chance for next season | {mine} are looking for a driver who wants to grow with the team | {mine} want a driver who scores points every week | {mine} are only interested in a winner for next season
looking-3: {mine} are taking their time over next season | {mine} are listening to drivers for next season | {mine} are in talks with drivers for next season | {mine} are in the market and intend to win there too
keep: they very much want to keep {name} | they would like to keep {name} and will sit down soon | {name}'s future depends on the last races | they want the best driver in {name}'s car
keep-2: {name} only has to be themselves to stay at {mine} | {name} only has to keep doing what they're doing | {name} has to score to stay at {mine} | {name} still has to convince them
target: holding on to {aim} in the Constructors' Championship is the target | {aim} in the Constructors' Championship would be real progress | {mine} have what it takes to finish {aim} in the Constructors' Championship | anything less than {aim} in the Constructors' Championship will raise questions
target-2: holding on to {aim} would make it a good season for {mine} | {aim} in the Constructors' Championship is realistic | both {mine} drivers have been told the target is {aim} | they expect everyone at {mine} to believe in {aim}
above: {mine} look at themselves before {above} | {mine} need two clean rounds to catch {above} | {above} are within reach | {mine} will catch {above}
above-2: they have great respect for {above} | {mine} can learn from {above}'s consistency | {above} don't do much better than {mine} | {above} have had it their way for long enough
below: {below} would deserve to be ahead if they did a better job | {mine} are keeping an eye on {below} | they only look up the table | {below} have to get past {mine} first
style: listening comes first as a team boss | they try to be clear with everyone | they ask a lot, of others and of themselves | winning comes before being liked
style-2: character matters most in a driver | consistency matters most in a driver | speed can't be taught | results are the only thing that matters in a driver
style-3: drivers get as long as they need at {mine} | a season is a fair chance for a driver at {mine} | a few rounds are enough to judge a driver | one race tells them most of what they need to know about a driver
break: {mine}'s drivers have earned a rest | {mine}'s drivers will mix rest with laps during the break | {mine}'s drivers have to practise during the break | they can see which drivers do their laps during the break
break-2: {mine} are on the right road ahead of {next} | {mine} have a few details to change before {next} | {mine} have to start their weekends better | the attitude has to change at {mine} before {next}
@driver
back-backed: +wants to repay their team boss's trust | their boss's support helps them drive with a clear head | they and their team boss see things the same way | their boss's support is no more than they've earned
back-backed-2: they couldn't ask for a better team than {mine} | they and their team boss are honest with each other | they give a lot back to {mine} | they judge people by what they do
back-pushed: their team boss is right to expect more | it's fair of their team boss to ask for more | they would have liked to hear it from their team boss first | they expect things from {mine} too
back-pushed-2: {mine} give them the car and may ask for results | they will talk to their team boss and move on | they see things differently from their team boss | people should look at the whole team before looking at them
back-pushed-3: they will give everything for {mine} | their answer to their team boss will come on track | pressure doesn't scare them | they know what they're worth, at {mine} or anywhere else
back-soft: they completely agree with their team boss | it's good to have some calm around them at {mine} | they agree with their team boss, but are a little less patient | they would set the bar higher than their team boss
back-soft-2: everyone at {mine} is in this together | their boss's words mostly match how it feels at {mine} | they would like to see their boss's words in the results | {mine} need to wake up a little
back-hard: they will do their part to get {mine} where their boss wants | everyone at {mine} wants the same thing | they want to win just as much as their team boss | it's easy to talk from the pit wall
back-hard-2: pressure from their team boss is the good kind | a little pressure is part of the job at {mine} | they ask more of themselves than anyone else does | their boss's words should put pressure on everyone at {mine}
back-broken: they are grateful for their time at {team} | a bit more honesty from {team} would have been welcome | they believed what {team} told them | everyone can read what {team} said
back-after: they wish the new {team} boss all the best | everyone does the {team} job differently | they know what they built at {team} | they will compare results with the new {team} boss at the end of the season
back-after-2: a new boss at {team} should have new ideas | they said similar things when they started at {team} | they would have put it differently from the new {team} boss | it's easy to talk in your first few weeks at {team}
back-new: they will help {name} wherever they can at {team} | new ideas from {name} are healthy for {team} | they expect ambition from {name} at {team} | they expect {name} to build {team} around the right driver
back-new-2: little changes for them under {name} at {team} | getting to know {name} will take a few weeks | {team} could use the fresh wind they hope {name} brings | everyone has to prove themselves again under {name}
back-new-3: things with {name} should start with trust | they want {name} to be clear with the drivers | they want {name} to aim high from the first day | they want {name} to give them what they need and let them get on with it
back-back: {name}'s return to {team} makes the family complete again | {name}'s return gives {team} some calm | they are fine with {name}'s return as long as {team} move forward | they want to see what is different about {name} this time
back-handed: they look back on their time in charge of {team} with pride | {name} will do a good job at {team} | they left {team} better than they found it | people will now see how much work {team} was
back-handed-2: +has advised {name} to look after the people at {team} | +has advised {name} to trust their own judgement at {team} | +has advised {name} not to change what works at {team} | {name} will need some luck at {team}
back-stood: running {team} changed how they look at every team boss | running {team} showed them how much a driver never sees | they know they can run a team if they ever have to | they make better decisions than people expected
back-stood-2: they would only run {team} again if really needed | they would rather drive than run {team} for now | they had more plans for {team} | they would run {team} again if given a full season
back-stood-3: running {team} has made them more grateful as a driver | they ask better questions since running {team} | running {team} helps them see more than others do | they don't need a boss to tell them what to do
back-joined: they are thankful to {old} after moving to {team} | {team} won them over with a clear plan | they can move forward at {team} | {team} understood what they're worth
back-joined-2: they will never forget what {old} did for them | there are no hard feelings with {old} | they still have a lot to show {old} | {old} will soon see them in their mirrors
back-joined-3: both {old} and {team} are full of good people | {team} offered them a role that suits them | ambition is what drew them to {team} | {team} saw what others missed
back-signed: the people at {team} convinced them to sign | a good conversation and a clear plan convinced them to join {team} | {team} are giving them the chance to show what they can do | {team} wanted a driver who can make the difference
back-signed-2: they want to bring good spirit and clean races to {team} | they want to bring some calm to {team} | pace is what they'll bring to {team} | {team} signed them for results
back-rookie: they are thankful for the chance {team} have given them | joining {team} is a big step | they plan to stay in this league for a while | a first contract was only a matter of time
back-rookie-2: they are looking forward to racing everyone on the grid | they want to learn from the experienced drivers | they are looking forward to racing the quickest drivers | they want to know whether whoever is in front can handle pressure
back-rookie-3: people can expect fair racing from them at {team} | they need a race or two, but learn fast | they don't give up a place easily | people will be hearing their name more often
back-ahead: {old} deserve everything they've got until the last lap | they will finish the season with {old} professionally | their mind is already on the next step at {team} | {old} will find out what they're losing
back-ahead-2: choosing {team} over {old} was hard | they need a new challenge at {team} | they can go further at {team} | {team} want to win as badly as they do
back-own: it's time to learn from others after driving for {old} | it's good to keep running {old} and driving apart | {team} give them the chance to go as far as they can as a driver | {team} want to win, and so do they
back-own-2: +has thanked everyone at {old} | nothing changes at {old} this season | signing for {team} is purely about their own driving | they expect {old} to make it hard for them on track
back-stays: {team} is where they belong | staying at {team} felt right | they and {team} are aiming for the same thing | other teams were interested, but {team} made the best case
back-stays-2: they want to give something back to the people at {team} | they want a step forward with {team} next season | they and {team} can fight at the front next season | they didn't stay at {team} to finish tenth
back-dropped: they are thankful for their time at {team} | they are disappointed to leave {team}, but will pick themselves up | they don't agree with {team}'s decision | losing them is {team}'s loss
back-dropped-2: they will look around after thanking everyone at {team} | they want to keep racing after leaving {team} | they are ready for their next team | whoever calls gets a driver with a point to prove
`;
const tables: Record<'driver' | 'boss', Map<string, string[]>> = { driver: new Map(), boss: new Map() };
{ let to = tables.driver; for (const l of SAYS.trim().split('\n')) { if (l[0] === '@') { to = tables[l.slice(1) as 'driver' | 'boss']; continue; } const i = l.indexOf(':'); to.set(l.slice(0, i), l.slice(i + 1).split('|').map((x) => x.trim())); } }
/** What the answer `pick` to that question comes down to, or nothing if there is no line for it. */
export const saysOf = (on: string, pick: number, boss = false): string | undefined => tables[boss ? 'boss' : 'driver'].get(on)?.[pick];
export const allSays = tables;

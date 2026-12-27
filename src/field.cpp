// One instance per generator worker. All positions are in a 1068-unit square.
// The only foreign calls take scalar inputs. No heap or host buffers.
namespace {
constexpr int side = 128;
constexpr double pitch = 1068.0 / side;
constexpr double count_scale = 1.0 / 16777216.0;
struct Site {
    double x;
    double y;
    double weight;
};
struct Field {
    Site sites[16][16];
    double values[side][side];
    double work[side][side];
    double space[side][side];
    double previous[side][side];
    double aged[side][side];
    double light[side][side];
    double wood[side][side];
};
double minimum(double a, double b) {
    return a < b ? a : b;
}
Field field{};
unsigned state = 1;
double uniform() {
    state ^= state << 13;
    state ^= state >> 17;
    state ^= state << 5;
    const double sample = (state >> 8) * count_scale;
    return sample;
}
void convolve() {
    for (int j = 0; j < side; ++j) {
        for (int i = 0; i < side; ++i) {
            const double left = field.values[j][(i+127)&127];
            const double right = field.values[j][(i+1)&127];
            field.work[j][i] = (left + right + 2*field.values[j][i]) * .25;
        }
    }
    for (int j = 0; j < side; ++j) {
        for (int i = 0; i < side; ++i) {
            const double up = field.work[(j+127)&127][i];
            const double down = field.work[(j+1)&127][i];
            field.values[j][i] = (up + down + 2*field.work[j][i]) * .25;
        }
    }
}
double value(int x, int y) {
    const double opening = minimum(1.,field.space[y][x]/62.);
    const double light = minimum(1.,field.light[y][x]/51.);
    const double stems = minimum(1.,field.wood[y][x]/31.);
    return field.values[y][x]*.76 + opening*1.14 + light*.94 + stems*.44;
}
}
extern "C" void landscape(unsigned seed) {
    state = seed | 1;
    for (int y = 0; y < 16; ++y) {
        for (int x = 0; x < 16; ++x) {
            Site& s = field.sites[y][x];
            s.x = (x + uniform())*8;
            s.y = (y + uniform())*8;
            s.weight = uniform() - .5;
        }
    }
    // A locally oriented Voronoi diagram, then binomial convolution.
    for (int y = 0; y < side; ++y) {
        for (int x = 0; x < side; ++x) {
            const int a = x/8;
            const int b = y/8;
            double distance = 10000;
            double mass = 0;
            const double tilt = field.sites[b][a].weight;
            for (int j = b-1; j <= b+1; ++j) {
                for (int i = a-1; i <= a+1; ++i) {
                    const Site& s = field.sites[j&15][i&15];
                    const double dx = x - s.x - 8*(i-(i&15));
                    const double dy = y - s.y - 8*(j-(j&15));
                    const double d = dx*dx+dy*dy+tilt*dx*dy;
                    mass = d < distance ? s.weight : mass;
                    distance = minimum(distance,d);
                }
            }
            field.values[y][x] = mass + .32*(uniform()-.5);
            field.space[y][x] = 150;
            field.light[y][x] = 150;
            field.wood[y][x] = 150;
            field.previous[y][x] = 150;
            field.aged[y][x] = 150;
        }
    }
    for (int pass=0; pass<6; ++pass) convolve();
}
extern "C" void plane(int start) {
    for (int y=0; y<side; ++y) {
        for (int x=0; x<side; ++x) {
            const double erosion = 10 + 24*field.values[y][x];
            const double nearby = field.space[y][x]+erosion;
            const double inherited = field.previous[y][x]+18;
            field.aged[y][x] = start ? 150 : inherited;
            field.previous[y][x] = start ? 150 : nearby;
            field.space[y][x] = minimum(field.previous[y][x],field.aged[y][x]);
        }
    }
}
namespace {
// 200 is the largest admitted radius. Reuse column distances for all rows.
// The footprint is narrower than a period, even at this radius.
constexpr int max_reach=static_cast<int>((200+74)/pitch)+2;
static_assert(2*max_reach+1<side);

template<int role>
void deposit(double x,double y,double radius) {
    const int cx=static_cast<int>(x/pitch);
    const int cy=static_cast<int>(y/pitch);
    const int reach=static_cast<int>((radius+74)/pitch)+2;
    const int first=cx-reach;
    const int width=2*reach+1;
    double squared[2*max_reach+1];
    for(int k=0;k<width;++k) {
        const double dx=(first+k)*pitch-x;
        squared[k]=dx*dx;
    }
    for(int j=cy-reach;j<=cy+reach;++j) {
        const double dy=j*pitch-y;
        const double row=dy*dy;
        const int b=j&127;
        for(int k=0;k<width;++k) {
            const double gap=__builtin_sqrt(squared[k]+row)-radius;
            const int a=(first+k)&127;
            field.space[b][a]=minimum(field.space[b][a],gap);
            if constexpr(role==1) {
                field.wood[b][a]=minimum(field.wood[b][a],gap);
            }
            if constexpr(role==2) {
                field.light[b][a]=minimum(field.light[b][a],gap);
            }
        }
    }
}
}
extern "C" void mark(double x,double y,double radius,int role) {
    if (!(x>=-200 && x<=1268 && y>=-200 && y<=1268 && radius>=0 && radius<=200)) return;
    // Wood and light start at 150 and can only decrease. The former
    // minimum with 150 on an unrelated plane was always redundant.
    switch(role) {
        case 1: deposit<1>(x,y,radius); break;
        case 2: deposit<2>(x,y,radius); break;
        default: deposit<0>(x,y,radius); break;
    }
}
extern "C" double potential(double x,double y) {
    if (!(x>=-300 && x<=1368 && y>=-300 && y<=1368)) return -10;
    const double u=x/pitch+128;
    const double v=y/pitch+128;
    const int i=static_cast<int>(u);
    const int j=static_cast<int>(v);
    const double a=u-i;
    const double b=v-j;
    const double t=value(i&127,j&127)*(1-a)+value((i+1)&127,j&127)*a;
    const double s=value(i&127,(j+1)&127)*(1-a)+value((i+1)&127,(j+1)&127)*a;
    return t*(1-b)+s*b;
}
extern "C" double clearance(double x,double y,int role) {
    if (!(x>=-300 && x<=1368 && y>=-300 && y<=1368)) return -10;
    const int i=static_cast<int>(x/pitch+128.5)&127;
    const int j=static_cast<int>(y/pitch+128.5)&127;
    if (role==2) return field.light[j][i];
    if (role==1) return field.wood[j][i];
    return field.space[j][i];
}
